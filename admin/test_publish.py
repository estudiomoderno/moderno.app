from hashlib import sha256
from unittest import TestCase, main
from unittest.mock import patch
from urllib.error import HTTPError

import publish as release

OLD = b'pagina anterior'
FILES = {'index.html': b'panel', 'panel.js': b'script', 'panel.css': b'estilos'}


class Server:
    def __init__(self):
        self.data = {'index.html': OLD, 'otro': b'intacto'}

    def pwd(self):
        return '/'

    def nlst(self):
        return list(self.data)

    def retrbinary(self, cmd, write):
        write(self.data[cmd[5:]])

    def storbinary(self, cmd, stream):
        self.data[cmd[5:]] = stream.read()

    def delete(self, name):
        del self.data[name]

    def mkd(self, folder):
        pass

    def rename(self, src, dst):
        self.data[dst] = self.data.pop(src)

    def public(self, path=''):
        if path.startswith('.moderno-'):
            raise HTTPError(path, 403, 'denegado', None, None)
        return self.data[path or 'index.html']


class ReleaseTest(TestCase):
    def setUp(self):
        self.server = Server()
        self.enterContext(patch.object(release, 'OLD', sha256(OLD).hexdigest()))
        self.enterContext(patch.object(release, 'public', self.server.public))
        self.verify = self.enterContext(patch.object(release, 'verify'))

    def publish(self):
        release.publish(self.server, FILES, OLD)

    def test_release(self):
        self.publish()
        self.verify.assert_called_once_with(FILES)
        for k, v in FILES.items():
            self.assertEqual(self.server.data[k], v)
        self.assertEqual(self.server.data['otro'], b'intacto')
        self.assertIn(OLD, self.server.data.values())

    def test_rollback(self):
        self.verify.side_effect = release.Stop('fallo simulado')
        with self.assertRaises(release.Stop):
            self.publish()
        self.assertEqual(self.server.data['index.html'], OLD)

    def test_wrong_directory_or_collision(self):
        for name in ('app', 'index.html', 'panel.js'):
            self.server.data[name] = b'otro contenido'
            before = self.server.data.copy()
            with self.assertRaises(release.Stop):
                self.publish()
            self.assertEqual(self.server.data, before)
            self.server = Server()

    def test_backup_must_be_private(self):
        with patch.object(release, 'public', lambda name: self.server.data[name]):
            with self.assertRaises(release.Stop):
                self.publish()
        self.assertEqual(self.server.data['index.html'], OLD)
        self.assertFalse(any(k.endswith('index.previous') for k in self.server.data))


if __name__ == '__main__':
    main()
