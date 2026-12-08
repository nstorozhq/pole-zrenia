"""Private participant API for ea.storozhq.ru. nginx serves the HTML."""
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import sqlite3
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

STATE = Path(os.environ.get("STATE_DIRECTORY", "/var/lib/ea-study"))
PHOTO = ("horizontal", "vertical", "equal")
DB = STATE / "answers.sqlite3"


def valid(test, value):
    if test == "photo":
        return value in PHOTO
    return (test == "memoryRange" and isinstance(value, list) and len(value) == 8
            and all(n is None or type(n) is int and 1 <= n <= 999 for n in value))


def connect():
    return sqlite3.connect(DB, timeout=10)


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, value=None):
        data = json.dumps(value, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def serve_api(self):
        auth = self.headers.get("Authorization", "")
        if not re.fullmatch(r"Bearer [0-9a-f]{48,64}", auth):
            return self.reply(403)
        token = auth[7:]
        if self.path == "/api/results" and self.command == "GET":
            if not hmac.compare_digest(token, self.server.master):
                return self.reply(403)
            with closing(connect()) as db:
                rows = [{"seat": s, "test": t, "value": json.loads(v)}
                        for s, t, v in db.execute("SELECT seat,test,value FROM answers ORDER BY seat,test")]
            return self.reply(200, rows)
        seat = self.server.participants.get(token)
        if seat is None:
            return self.reply(403)
        if self.path == "/api/session" and self.command == "GET":
            with closing(connect()) as db:
                state = {t: json.loads(v) for t, v in db.execute(
                    "SELECT test,value FROM answers WHERE seat=?", (seat,))}
            return self.reply(200, {"seat": seat, **state})
        if self.path != "/api/answer" or self.command != "POST":
            return self.reply(404)
        length = self.headers.get("Content-Length", "")
        if not re.fullmatch(r"[0-9]{1,3}", length) or not 1 <= int(length) <= 256:
            return self.reply(400)
        try:
            body = json.loads(self.rfile.read(int(length)))
        except (ValueError, UnicodeDecodeError):
            return self.reply(400)
        if not isinstance(body, dict) or not valid(body.get("test"), body.get("value")):
            return self.reply(400)
        test = body["test"]
        with closing(connect()) as db, db:
            db.execute("INSERT OR IGNORE INTO answers(seat,test,value) VALUES(?,?,?)",
                       (seat, test, json.dumps(body["value"])))
            stored, = db.execute("SELECT value FROM answers WHERE seat=? AND test=?", (seat, test)).fetchone()
        return self.reply(200, {"seat": seat, "test": test, "value": json.loads(stored)})

    do_GET = serve_api
    do_POST = serve_api


def main():
    os.umask(0o077)
    # Provision this private token file before starting the service.
    master = Path(os.environ.get("EA_MASTER_FILE", "/etc/ea-study/organizer.key")).read_text().strip()
    if not re.fullmatch(r"[0-9a-f]{48,64}", master):
        raise SystemExit("Invalid organizer key format")
    with closing(connect()) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS answers (seat INTEGER NOT NULL, test TEXT NOT NULL, "
                   "value TEXT NOT NULL, PRIMARY KEY(seat,test))")
    server = ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("EA_PORT", "18462"))), Handler)
    server.master = master
    server.participants = {hashlib.sha256(f"{master}|{seat}".encode()).hexdigest(): seat
                           for seat in range(1, 21)}
    server.serve_forever()


if __name__ == "__main__":
    main()
