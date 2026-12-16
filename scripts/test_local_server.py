#!/usr/bin/env python3
"""Unit tests for Tailscale and loopback access filtering in local_server."""

from __future__ import annotations

import ipaddress
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))

from local_server import (  # noqa: E402
    TailscaleAccessMixin,
    decode_image_data_url,
    is_allowed_host_header,
    is_allowed_ip,
    is_same_origin_request,
    parse_agy_models_output,
    parse_tailscale_ips_from_ifconfig,
    validate_model_id,
    validate_subscription_cli,
)


class FakeSocket:
    def __init__(self, local_ip: str) -> None:
        self._local_ip = local_ip

    def getsockname(self) -> tuple[str, int]:
        return (self._local_ip, 18765)


class LocalServerAccessTests(unittest.TestCase):
    def test_allows_loopback_and_tailscale_addresses(self) -> None:
        allowed = [
            "127.0.0.1",
            "::1",
            "::ffff:127.0.0.1",
            "100.90.188.79",
            "100.64.0.1",
            "100.127.255.254",
            "::ffff:100.90.188.79",
            "fd7a:115c:a1e0::1",
            "fd7a:115c:a1e0:ab12::34%utun4",
        ]
        for addr in allowed:
            with self.subTest(addr=addr):
                self.assertTrue(is_allowed_ip(addr))

    def test_blocks_lan_and_public_addresses(self) -> None:
        blocked = [
            "192.168.0.15",
            "192.168.30.90",
            "10.0.0.5",
            "172.16.0.1",
            "100.63.255.255",
            "100.128.0.0",
            "8.8.8.8",
            "fe80::1",
            "not-an-ip",
            "",
        ]
        for addr in blocked:
            with self.subTest(addr=addr):
                self.assertFalse(is_allowed_ip(addr))

    def test_verify_request_requires_verified_tailscale_interface_or_loopback(self) -> None:
        verifier = TailscaleAccessMixin()
        verified = frozenset({ipaddress.ip_address("100.90.188.79")})

        # Loopback works even without Tailscale active
        self.assertTrue(
            verifier.verify_request(FakeSocket("127.0.0.1"), ("127.0.0.1", 51234), frozenset())
        )
        self.assertTrue(
            verifier.verify_request(FakeSocket("::1"), ("::1", 51234), frozenset())
        )

        # Verified Tailscale local IP + Tailscale peer IP allowed
        self.assertTrue(
            verifier.verify_request(
                FakeSocket("::ffff:100.90.188.79"),
                ("::ffff:100.118.44.83", 51234),
                verified,
            )
        )

        # CGNAT address on a Wi-Fi interface (not in verified utun Tailscale IPs) is blocked
        self.assertFalse(
            verifier.verify_request(
                FakeSocket("100.64.12.34"),
                ("100.64.12.99", 51234),
                verified,
            )
        )

        # Regular LAN and mixed loopback/non-loopback are blocked
        self.assertFalse(
            verifier.verify_request(
                FakeSocket("192.168.30.90"),
                ("192.168.30.12", 51234),
                verified,
            )
        )
        self.assertFalse(
            verifier.verify_request(
                FakeSocket("100.90.188.79"),
                ("127.0.0.1", 51234),
                verified,
            )
        )

    def test_ifconfig_parser_ignores_non_utun_cgnat_interfaces(self) -> None:
        sample = """
en0: flags=8863<UP,BROADCAST,SMART,RUNNING,SIMPLEX,MULTICAST> mtu 1500
\tinet 100.64.5.10 netmask 0xffff0000 broadcast 100.64.255.255
\tinet 192.168.30.25 netmask 0xffffff00 broadcast 192.168.30.255
utun4: flags=8051<UP,POINTOPOINT,RUNNING,MULTICAST> mtu 1280
\tinet 100.90.188.79 --> 100.90.188.79 netmask 0xffffffff
\tinet6 fd7a:115c:a1e0::1234 prefixlen 128
"""
        parsed = parse_tailscale_ips_from_ifconfig(sample)
        self.assertEqual(
            parsed,
            frozenset(
                {
                    ipaddress.ip_address("100.90.188.79"),
                    ipaddress.ip_address("fd7a:115c:a1e0::1234"),
                }
            ),
        )

    def test_parse_agy_models_output_extracts_valid_entries(self) -> None:
        sample = (
            "Fetching available models...\n"
            "gemini-4-neon-medium\tGemini 4 Neon (Medium)\n"
            "claude-sonnet-5-5-high\tClaude Sonnet 5.5 (High)\n"
            "gemini-4-neon-medium\tDuplicate Should Ignore\n"
            "bad model id\tInvalid\n"
        )
        self.assertEqual(
            parse_agy_models_output(sample),
            [
                {"id": "gemini-4-neon-medium", "label": "Gemini 4 Neon (Medium)"},
                {"id": "claude-sonnet-5-5-high", "label": "Claude Sonnet 5.5 (High)"},
            ],
        )

    def test_validate_model_id_rejects_flag_or_shell_injection(self) -> None:
        self.assertEqual(validate_model_id(" gemini-4-neon-medium "), "gemini-4-neon-medium")
        for bad in ["", "--model", "foo;rm -rf /", "../etc/passwd"]:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    validate_model_id(bad)

    def test_decode_image_data_url_validates_mime_and_base64(self) -> None:
        png_1x1 = (
            "data:image/png;base64,"
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        )
        raw, ext = decode_image_data_url(png_1x1)
        self.assertEqual(ext, ".png")
        self.assertTrue(raw.startswith(b"\x89PNG"))

        with self.assertRaises(ValueError):
            decode_image_data_url("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=")
        with self.assertRaises(ValueError):
            decode_image_data_url("not-a-data-url")

    def test_host_and_origin_guards_block_dns_rebinding_and_csrf(self) -> None:
        self.assertTrue(is_allowed_host_header("127.0.0.1:18765"))
        self.assertTrue(is_allowed_host_header("localhost:18765"))
        self.assertTrue(is_allowed_host_header("[::1]:18765"))
        self.assertTrue(is_allowed_host_header("100.90.188.79:18765"))
        self.assertTrue(is_allowed_host_header("macbookair.tail16a1b9.ts.net:18765"))
        self.assertFalse(is_allowed_host_header("evil.example.com:18765"))
        self.assertFalse(is_allowed_host_header("192.168.0.10:18765"))

        self.assertTrue(is_same_origin_request(None, "127.0.0.1:18765"))
        self.assertTrue(is_same_origin_request("http://127.0.0.1:18765", "127.0.0.1:18765"))
        self.assertTrue(is_same_origin_request("https://macbookair.tail16a1b9.ts.net:8443", "macbookair.tail16a1b9.ts.net:8443"))
        self.assertFalse(is_same_origin_request("https://attacker.example", "127.0.0.1:18765"))
        self.assertFalse(is_same_origin_request("null", "127.0.0.1:18765"))

    def test_validate_subscription_cli_allows_only_supported_clis(self) -> None:
        self.assertEqual(validate_subscription_cli(""), "agy")
        self.assertEqual(validate_subscription_cli("agy"), "agy")
        self.assertEqual(validate_subscription_cli("claude"), "claude")
        self.assertEqual(validate_subscription_cli("codex"), "codex")
        with self.assertRaises(ValueError):
            validate_subscription_cli("bash")


if __name__ == "__main__":
    unittest.main()
