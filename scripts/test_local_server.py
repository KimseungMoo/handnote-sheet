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
    is_allowed_ip,
    parse_tailscale_ips_from_ifconfig,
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


if __name__ == "__main__":
    unittest.main()
