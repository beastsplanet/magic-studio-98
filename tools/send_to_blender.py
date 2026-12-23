"""One-way Magic Studio -> Blender 5.3 export via the local Blender MCP extension."""
from datetime import datetime
import json
import os
from pathlib import Path
import socket
import subprocess
import time
import tempfile

TOOLS = Path(__file__).resolve().parent
PROJECT = TOOLS.parent
BLENDER = os.environ.get('BLENDER_EXE', r'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe')


def send_via_mcp(folder, stem):
    with socket.socket() as reserve:
        reserve.bind(('127.0.0.1', 0))
        address = reserve.getsockname()
    job = [BLENDER, '-b', '--disable-autoexec', '--command', 'blender_mcp',
           '--host', address[0], '--port', str(address[1])]
    code = ('base = ' + repr(str(folder)) + '\nstem = ' + repr(stem) + '\n'
            + (TOOLS / 'stage.py').read_text(encoding='utf-8-sig'))
    request = json.dumps(dict(type='execute', code=code, strict_json=False)).encode() + b'\0'
    with subprocess.Popen(job, cwd=PROJECT) as server:
        try:
            deadline = time.monotonic() + 40
            while server.poll() is None:
                try:
                    sock = socket.create_connection(address, timeout=1)
                    break
                except OSError:
                    if time.monotonic() > deadline:
                        raise TimeoutError('Blender MCP did not start on loopback')
                    time.sleep(.15)
            else:
                raise RuntimeError('Enable the Blender MCP extension in Blender 5.3')
            with sock:
                sock.settimeout(180)
                sock.sendall(request)
                response = bytearray()
                while not response.endswith(b'\0'):
                    chunk = sock.recv(65536)
                    if not chunk:
                        raise ConnectionError('Blender MCP disconnected during export')
                    response.extend(chunk)
                reply = json.loads(response[:-1])
                print(reply.get('stdout', ''))
                if reply.get('status') != 'ok':
                    raise RuntimeError(reply.get('message', 'Blender export failed'))
        finally:
            # Only the temporary background process created for this export.
            if server.poll() is None:
                server.terminate()


def main():
    folder = PROJECT / 'Blender' / datetime.now().strftime('%Y%m%d-%H%M%S')
    folder.mkdir(parents=True, exist_ok=False)
    stem = 'Magic-Studio'
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        tmp = Path(tmp)
        subprocess.run(['node', 'tools/bake.mjs','--check', str(tmp/(stem+'.glb'))],
                       check=True, cwd=PROJECT)
        send_via_mcp(tmp, stem)
        args = [BLENDER, '-b', '--factory-startup', '--disable-autoexec']
        for suffix, script in [('.stage.blend', 'finalize.py'), ('.blend', 'verify.py')]:
            subprocess.run([*args, str(tmp/(stem+suffix)), '--python-exit-code', '1',
                            '--python', str(TOOLS/script)], cwd=PROJECT, check=True)
        for suffix in ['.blend', '.glb', '.checks.txt']:
            (tmp/(stem+suffix)).rename(folder/(stem+suffix))
    print(folder)


if __name__ == '__main__':
    main()

