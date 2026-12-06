"""Check the real API against the disposable database from the restore drill."""

import base64
import json
from pathlib import Path
import socket
import subprocess
import sys
import time
from urllib.request import Request, urlopen


def check(scratch, database_url, business_id, variant_id, encoded_pixel):
    session = json.loads(subprocess.check_output(
        [scratch / "preview", "session", "-database-url", database_url, "-role", "customer"],
        stderr=subprocess.DEVNULL,
    ))
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"

    def get(path, signed_in=False):
        headers = {"Authorization": f"Bearer {session['token']}"} if signed_in else {}
        with urlopen(Request(f"{origin}/api/v1{path}", headers=headers), timeout=1) as response:
            return response.headers.get_content_type(), response.read()

    log_path = scratch / "api.log"
    # Start with a clean environment so credentials from the calling shell cannot
    # enable SMS, billing, or payment integrations against the restored preview.
    with log_path.open("wb") as log, subprocess.Popen(
        [scratch / "api"],
        env={"DATABASE_URL": database_url, "API_ADDR": f"127.0.0.1:{port}", "FRONTEND_ORIGIN": origin},
        stdout=log,
        stderr=log,
    ) as api:
        try:
            for _ in range(40):
                if api.poll() is not None:
                    raise RuntimeError("The restored API exited before it became ready")
                try:
                    if json.loads(get("/ready")[1]) == {"status": "ok"}:
                        break
                except OSError:
                    pass
                time.sleep(0.25)
            else:
                raise RuntimeError("The restored API did not become ready")

            orders = json.loads(get("/orders", signed_in=True)[1])["data"]
            if not orders:
                raise RuntimeError("The fixture customer's recovered order history is empty")
            order = json.loads(get(f"/orders/{orders[0]['id']}", signed_in=True)[1])
            if order["id"] != orders[0]["id"] or order["customer_id"] != session["user_id"]:
                raise RuntimeError("The recovered order did not match the fixture customer")

            expected = base64.b64decode(encoded_pixel)
            for path in (f"/stringers/{business_id}/images/profile", f"/strings/{variant_id}/photo"):
                content_type, image = get(path)
                if content_type != "image/png" or image != expected:
                    raise RuntimeError(f"The restored image did not match its fixture at {path}")
        except (OSError, ValueError, RuntimeError) as error:
            print(log_path.read_text(), file=sys.stderr, end="")
            raise SystemExit(f"Restored preview check failed: {error}") from error
        finally:
            api.terminate()
            try:
                api.wait(timeout=4)
            except subprocess.TimeoutExpired:
                api.kill()

    print("Restored API ready. Customer order, business image and string photo verified.")


if __name__ == "__main__":
    check(Path(sys.argv[1]), *sys.argv[2:])
