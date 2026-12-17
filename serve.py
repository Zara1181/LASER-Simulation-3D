#!/usr/bin/env python3
"""Small static server for LASERLAB 3D.

Python's built-in ``http.server`` uses a tiny listen backlog.  A browser
opening two dozen ES modules at once can overflow it on Windows, which shows
up as echo ``ERR_CONNECTION_REFUSED`` for a few modules and a blank bench.
This server keeps the same simple behaviour but accepts a large burst and
disables caching, so a reload always gets the current files.
"""
import http.server
import os
import socketserver
import sys

HOST = os.environ.get("LASERLAB_HOST", "127.0.0.1")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 256


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    with Server((HOST, PORT), Handler) as httpd:
        print(f"LASERLAB 3D serving on http://{HOST}:{PORT}", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
