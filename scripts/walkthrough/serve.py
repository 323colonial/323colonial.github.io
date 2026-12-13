"""Local preview server: python3 scripts/walkthrough/serve.py [port]

Like `python3 -m http.server`, but with a deeper listen queue (the game opens
about fifty requests at once, which the stock server drops) and no caching.
"""
import functools, http.server, os, sys, threading

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))


class Handler(http.server.SimpleHTTPRequestHandler):
    note_lock = threading.Lock()  # ponytail: serialize local note writes; use a store if multi-user.
    notes_dir = ".walkthrough-notes"

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass

    def do_POST(self):
        """K in the game posts here: the spot is appended to .walkthrough-notes/notes.txt and
        the view saved beside it as NNN.jpg, so problem views can be read back later."""
        if self.path != "/__note":
            self.send_error(404)
            return
        import base64, binascii, json, time
        host = self.headers.get("Host", "")
        port = self.server.server_address[1]
        if host not in (f"127.0.0.1:{port}", f"localhost:{port}") or self.headers.get("Origin") != "http://" + host:
            self.send_error(403, "Same-origin local preview requests only")
            return
        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            self.send_error(411, "Content-Length required")
            return
        try:
            size = int(raw_len)
        except ValueError:
            self.send_error(400, "Invalid Content-Length")
            return
        if size > 4 * 1024 * 1024:
            self.send_error(413)
            return
        if size <= 0:
            self.send_error(400, "Empty note payload")
            return
        try:
            body = self.rfile.read(size)
            if len(body) != size:
                raise ValueError("Incomplete note payload")
            d = json.loads(body)
            if not isinstance(d, dict) or not isinstance(d.get("note"), str) or len(d["note"]) > 8000:
                raise ValueError("Invalid note")
            image = d.get("image", "")
            if not isinstance(image, str) or not image.startswith("data:image/jpeg;base64,"):
                raise ValueError("JPEG required")
            image = base64.b64decode(image.split(",", 1)[1], validate=True)
            if not image.startswith(b"\xff\xd8\xff"):
                raise ValueError("Invalid JPEG")
        except (ValueError, UnicodeError, binascii.Error):
            self.send_error(400, "Invalid note payload")
            return
        notes_dir = getattr(self, "notes_dir", ".walkthrough-notes")
        try:
            with self.note_lock:
                os.makedirs(notes_dir, exist_ok=True)
                n = max((int(f[:-4]) for f in os.listdir(notes_dir)
                         if f.endswith(".jpg") and f[:-4].isdigit()), default=0) + 1
                with open(os.path.join(notes_dir, "%03d.jpg" % n), "xb") as f:
                    f.write(image)
                with open(os.path.join(notes_dir, "notes.txt"), "a", encoding="utf-8") as f:
                    f.write("%03d  %s  %s\n" % (n, time.strftime("%H:%M:%S"), " ".join(d["note"].splitlines())))
        except OSError:
            self.send_error(500, "Could not save note")
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"n": n}).encode())


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 256
    daemon_threads = True


def make_handler(root=ROOT, notes_dir=None):
    class LocalHandler(Handler):
        pass
    LocalHandler.notes_dir = os.path.join(root, ".walkthrough-notes") if notes_dir is None else notes_dir
    return functools.partial(LocalHandler, directory=root)


def serve(port=8377, root=ROOT):
    print("http://127.0.0.1:%d/walkthrough/" % port, flush=True)
    Server(("127.0.0.1", port), make_handler(root)).serve_forever()


if __name__ == "__main__":
    serve(int(sys.argv[1]) if len(sys.argv) > 1 else 8377)
