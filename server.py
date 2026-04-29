from http.server import HTTPServer, SimpleHTTPRequestHandler
from urllib.parse import parse_qs, urlparse
import json
import random
import os

rooms = {}
rooms_file = 'rooms.json'


def load_rooms():
    global rooms
    if os.path.exists(rooms_file):
        try:
            with open(rooms_file, 'r', encoding='utf-8') as f:
                rooms = json.load(f)
        except Exception:
            rooms = {}
    else:
        rooms = {}


def save_rooms():
    try:
        with open(rooms_file, 'w', encoding='utf-8') as f:
            json.dump(rooms, f, ensure_ascii=False, indent=2)
    except Exception:
        pass


def generate_room_code():
    while True:
        code = ''.join(random.choices('0123456789', k=7))
        if code not in rooms:
            return code

load_rooms()


class ConversationHandler(SimpleHTTPRequestHandler):
    def _set_headers(self, status=200, content_type='application/json'):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_OPTIONS(self):
        self._set_headers(204)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/room/') and parsed.path.endswith('/messages'):
            parts = parsed.path.strip('/').split('/')
            if len(parts) == 3 and parts[2] == 'messages':
                code = parts[1]
                if code in rooms:
                    self._set_headers(200)
                    self.wfile.write(json.dumps({'status': 'success', 'messages': rooms[code]['messages']}).encode('utf-8'))
                    return
                self._set_headers(404)
                self.wfile.write(json.dumps({'status': 'error', 'message': 'Sala não encontrada.'}).encode('utf-8'))
                return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == '/room/create':
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length).decode('utf-8')
            data = parse_qs(body)
            name = data.get('name', [''])[0].strip()
            code = data.get('code', [''])[0].strip()
            if not code:
                code = generate_room_code()
            if code in rooms and rooms[code]['owner'] != name:
                self._set_headers(409)
                self.wfile.write(json.dumps({'status': 'error', 'message': 'Código já em uso.'}).encode('utf-8'))
                return
            if code not in rooms:
                rooms[code] = {
                    'owner': name,
                    'messages': [
                        {'name': 'Sistema', 'text': f'Sala criada com sucesso. Código {code}.'},
                    ],
                }
                save_rooms()
            self._set_headers(200)
            self.wfile.write(json.dumps({'status': 'success', 'code': code}).encode('utf-8'))
            return

        if parsed.path == '/room/join':
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length).decode('utf-8')
            data = parse_qs(body)
            code = data.get('code', [''])[0].strip()
            if code in rooms:
                self._set_headers(200)
                self.wfile.write(json.dumps({'status': 'success', 'code': code}).encode('utf-8'))
            else:
                self._set_headers(404)
                self.wfile.write(json.dumps({'status': 'error', 'message': 'Código não encontrado.'}).encode('utf-8'))
            return

        if parsed.path.startswith('/room/') and parsed.path.endswith('/send'):
            parts = parsed.path.strip('/').split('/')
            if len(parts) == 3 and parts[2] == 'send':
                code = parts[1]
                if code in rooms:
                    content_length = int(self.headers.get('Content-Length', 0))
                    body = self.rfile.read(content_length).decode('utf-8')
                    data = parse_qs(body)
                    name = data.get('name', [''])[0].strip() or 'Visitante'
                    text = data.get('text', [''])[0].strip()
                    if text:
                        rooms[code]['messages'].append({'name': name, 'text': text})
                        save_rooms()
                    self._set_headers(200)
                    self.wfile.write(json.dumps({'status': 'success'}).encode('utf-8'))
                    return
                self._set_headers(404)
                self.wfile.write(json.dumps({'status': 'error', 'message': 'Sala não encontrada.'}).encode('utf-8'))
                return

        if parsed.path == '/contact':
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length).decode('utf-8')
            data = parse_qs(body)
            name = data.get('name', [''])[0]
            email = data.get('email', [''])[0]
            message = data.get('message', [''])[0]
            print(f'Contato recebido: {name} <{email}> - {message}')
            response = {
                'status': 'success',
                'message': 'Obrigado! Sua mensagem foi recebida e retornaremos em breve.',
            }
            self._set_headers(200)
            self.wfile.write(json.dumps(response).encode('utf-8'))
            return

        super().do_POST()


if __name__ == '__main__':
    port = 8000
    server_address = ('', port)
    httpd = HTTPServer(server_address, ConversationHandler)
    print(f'Servindo em http://localhost:{port}')
    httpd.serve_forever()
