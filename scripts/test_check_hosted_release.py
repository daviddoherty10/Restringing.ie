import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import subprocess
import sys
import threading
import unittest


CHECKER = Path(__file__).with_name("check-hosted-release.py")


class AvailabilityHandler(BaseHTTPRequestHandler):
    readiness = 200
    landing_body = b"<h1>Your next restring</h1>"
    request_id = "preview-1/fixture-000001"

    def do_GET(self):
        if self.path == "/landing/":
            status, body = 200, self.landing_body
        elif self.path == "/":
            status, body = 200, b'<div id="root"></div>'
        elif self.path == "/api/v1/ready":
            status = self.readiness
            body = b'{"status":"ok"}' if status == 200 else b'{"error":{"code":"not_ready"}}'
        else:
            status, body = 404, b""
        self.send_response(status)
        if self.path == "/api/v1/ready" and status == 503:
            self.send_header("X-Request-ID", self.request_id)
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


class AvailabilityTest(unittest.TestCase):
    def setUp(self):
        self.server = HTTPServer(("127.0.0.1", 0), AvailabilityHandler)
        self.addCleanup(self.server.server_close)
        self.thread = threading.Thread(target=self.server.serve_forever)
        self.thread.start()
        self.addCleanup(self.thread.join)
        self.addCleanup(self.server.shutdown)

    def check(self):
        url = f"http://127.0.0.1:{self.server.server_port}"
        return subprocess.run(
            [sys.executable, CHECKER, "--availability-only", "--preview", url, "--landing", f"{url}/landing"],
            capture_output=True,
            text=True,
            timeout=10,
            env={**os.environ, "no_proxy": "127.0.0.1"},
        )

    def test_readiness_failure_and_recovery(self):
        self.assertEqual(self.check().returncode, 0)
        AvailabilityHandler.readiness = 503
        self.addCleanup(setattr, AvailabilityHandler, "readiness", 200)
        result = self.check()
        self.assertEqual(result.returncode, 1)
        self.assertIn("Coming-soon page OK", result.stdout)
        self.assertIn("Marketplace OK", result.stdout)
        self.assertIn("API readiness failed", result.stdout)
        self.assertIn("HTTP 503 (request ID preview-1/fixture-000001)", result.stdout)

        self.addCleanup(setattr, AvailabilityHandler, "request_id", "preview-1/fixture-000001")
        for request_id in ("untrusted value", "folded\r\n\tvalue", "X" * 129):
            with self.subTest(request_id=request_id):
                AvailabilityHandler.request_id = request_id
                result = self.check()
                self.assertEqual(result.returncode, 1)
                self.assertIn("HTTP 503", result.stdout)
                self.assertNotIn("request ID", result.stdout)

        AvailabilityHandler.readiness = 200
        result = self.check()
        self.assertEqual(result.returncode, 0)
        self.assertIn("API readiness OK", result.stdout)

    def test_redesigned_landing_is_recognized(self):
        AvailabilityHandler.landing_body = b'<body data-page="coming-soon"><h1>Find your local racket stringer.</h1></body>'
        self.addCleanup(setattr, AvailabilityHandler, "landing_body", b"<h1>Your next restring</h1>")
        result = self.check()
        self.assertEqual(result.returncode, 0)
        self.assertIn("Coming-soon page OK", result.stdout)

        AvailabilityHandler.landing_body = b'<body data-page="coming-soon"><div id="root"></div></body>'
        result = self.check()
        self.assertEqual(result.returncode, 1)
        self.assertIn("Expected the coming-soon page", result.stdout)
