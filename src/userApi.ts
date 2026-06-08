import { createServer, IncomingMessage, ServerResponse } from 'http';

// Simulated DB
const users: Record<string, { id: string; name: string; email: string; password: string }> = {
  '1': { id: '1', name: 'Alice', email: 'alice@example.com', password: 'hunter2' },
  '2': { id: '2', name: 'Bob',   email: 'bob@example.com',   password: 'password123' },
};

function getBody(req: IncomingMessage): Promise<string> {
  return new Promise(resolve => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => resolve(body));
  });
}

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
  const url = req.url ?? '/';
  const method = req.method ?? 'GET';

  // GET /users/:id — no auth check
  if (method === 'GET' && url.startsWith('/users/')) {
    const id = url.split('/')[2];
    const user = users[id];
    // Bug: no check if user is undefined — will throw on unknown id
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: user.id, name: user.name, password: user.password }));
    return;
  }

  // POST /login — SQL injection style pattern (building query string)
  if (method === 'POST' && url === '/login') {
    const body = await getBody(req);
    const { username, password } = JSON.parse(body);
    // Security: password compared in plaintext, no hashing
    const found = Object.values(users).find(u => u.name === username && u.password === password);
    if (found) {
      // Bug: token is just the user id, trivially forgeable
      const token = Buffer.from(found.id).toString('base64');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ token }));
    } else {
      res.writeHead(401);
      res.end('Unauthorized');
    }
    return;
  }

  // DELETE /users/:id — no authorization, anyone can delete anyone
  if (method === 'DELETE' && url.startsWith('/users/')) {
    const id = url.split('/')[2];
    delete users[id];
    res.writeHead(200);
    res.end('deleted');
    return;
  }

  res.writeHead(404);
  res.end('Not found');
}

const server = createServer(handleRequest);
// Performance: no connection timeout set, server can be held open indefinitely
server.listen(3000, () => console.log('Server running on port 3000'));
