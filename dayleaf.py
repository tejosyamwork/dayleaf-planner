"""Run Dayleaf locally with Python 3: python dayleaf.py

To start with a browser export, run: python dayleaf.py --import-json dayleaf-planner.json
"""

import argparse
import json
import sqlite3
import sys
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path


ROOT = Path(__file__).resolve().parent
DB_PATH = Path.home() / ".dayleaf" / "planner.sqlite3"
MAX_BYTES = 32 * 1024 * 1024


def validate(raw):
    data = json.loads(raw)
    if not isinstance(data, dict) or not isinstance(data.get("habits"), list):
        raise ValueError("Expected a Dayleaf planner export with a habits list.")
    if not isinstance(data.get("done"), dict):
        raise ValueError("Expected a Dayleaf check-in history.")
    return json.dumps(data, ensure_ascii=False, allow_nan=False)


class PlannerHandler(BaseHTTPRequestHandler):
    def reply(self, status, body=b"", content_type="text/plain; charset=utf-8"):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def local_host(self):
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def do_GET(self):
        if not self.local_host():
            return self.reply(403)
        if self.path == "/dayleaf-tracking.js":
            return self.reply(200, (ROOT / "dayleaf-tracking.js").read_bytes(), "text/javascript")
        if self.path not in ("/", "/daily-habits.html"):
            return self.reply(404)
        revision, data = self.server.db.execute("SELECT revision, data FROM planner WHERE id=1").fetchone()
        # Embed JSON as inert text even when a notebook entry contains HTML.
        initial = data.replace("<", "\\u003c")
        html = (ROOT / "daily-habits.html").read_text(encoding="utf-8")
        bootstrap = f'<script id="saved-planner" type="application/json">{initial}</script>'
        html = html.replace("<script>", bootstrap + "<script>", 1)
        html = html.replace("let state={", f"let revision={revision};\nlet state={{", 1)
        html = html.replace("localStorage.getItem(key)", "document.getElementById('saved-planner').textContent", 1)
        html = html.replace("localStorage.setItem(key,JSON.stringify(state))", """
          const req=new XMLHttpRequest()
          req.open('POST','/save',false)
          req.setRequestHeader('Content-Type','application/json')
          req.setRequestHeader('If-Match',String(revision))
          req.send(JSON.stringify(state))
          if(req.status===409){el('warning').textContent='Another tab saved changes. Reload before editing again.';return}
          if(req.status!==200)throw Error('Save failed')
          revision=Number(req.responseText)
        """, 1)
        return self.reply(200, html.encode(), "text/html; charset=utf-8")

    def do_POST(self):
        if self.path != "/save":
            return self.reply(404)
        if not self.local_host() or self.headers.get("Origin") != "http://" + self.headers["Host"]:
            return self.reply(403)
        try:
            length = int(self.headers.get("Content-Length", "-1"))
            if not 0 < length <= MAX_BYTES:
                return self.reply(413)
            revision = int(self.headers["If-Match"])
            data = validate(self.rfile.read(length))
        except (TypeError, ValueError):
            return self.reply(400)
        with self.server.db as db:
            updated = db.execute("UPDATE planner SET data=?, revision=revision+1 WHERE id=1 AND revision=?",
                                 (data, revision)).rowcount
        return self.reply(200, str(revision + 1).encode()) if updated else self.reply(409)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--import-json", type=Path, help="Initialize an empty database from a Dayleaf export.")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    with HTTPServer(("127.0.0.1", args.port), PlannerHandler) as server:
        DB_PATH.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(DB_PATH)
        try:
            with db:
                db.execute("CREATE TABLE IF NOT EXISTS planner (id INTEGER PRIMARY KEY, revision INTEGER, data TEXT)")
                db.execute("INSERT OR IGNORE INTO planner VALUES (1,0,?)",
                           (json.dumps({"habits": ["Read", "Move", "Reflect"], "done": {}}),))
                if args.import_json:
                    data = validate(args.import_json.read_text(encoding="utf-8-sig"))
                    if not db.execute("UPDATE planner SET data=?, revision=1 WHERE id=1 AND revision=0", (data,)).rowcount:
                        raise ValueError("Import requires an empty planner to protect existing progress.")
            server.db = db
            url = f"http://127.0.0.1:{server.server_port}/"
            print(f"Dayleaf is running at {url}. Press Ctrl+C to stop.", flush=True)
            if not args.no_browser:
                webbrowser.open(url)
            server.serve_forever()
        finally:
            db.close()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except (ValueError, OSError, sqlite3.Error) as error:
        sys.exit(str(error))
