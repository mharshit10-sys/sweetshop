const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = process.env.PORT || 3000;
const PROJECT_ROOT = path.join(__dirname, "..");
const FRONTEND_DIR = path.join(PROJECT_ROOT, "frontend");
const DATA_DIR = path.join(__dirname, "data");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");
const USERS_FILE = path.join(DATA_DIR, "users.json");

function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(ORDERS_FILE)) {
    fs.writeFileSync(ORDERS_FILE, "[]", "utf8");
  }

  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, "[]", "utf8");
  }
}

function readOrders() {
  ensureStorage();
  try {
    return JSON.parse(fs.readFileSync(ORDERS_FILE, "utf8"));
  } catch (error) {
    return [];
  }
}

function writeOrders(orders) {
  ensureStorage();
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), "utf8");
}

function readUsers() {
  ensureStorage();
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, "utf8"));
  } catch (error) {
    return [];
  }
}

function writeUsers(users) {
  ensureStorage();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf8");
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  };
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  response.end(JSON.stringify(payload));
}

function sendFile(response, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon"
  };

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("File not found");
      return;
    }

    response.writeHead(200, {
      "Content-Type": types[ext] || "application/octet-stream"
    });
    response.end(content);
  });
}

function collectBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", chunk => {
      body += chunk;
      if (body.length > 1e6) {
        reject(new Error("Payload too large"));
      }
    });

    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(new Error("Invalid JSON"));
      }
    });

    request.on("error", reject);
  });
}

function buildOrder(payload) {
  const items = Array.isArray(payload.items) ? payload.items : [];
  const customerName = String(payload.customerName || "").trim();
  const phone = String(payload.phone || "").trim();
  const address = String(payload.address || "").trim();
  const userId = String(payload.userId || "").trim();
  const userEmail = String(payload.userEmail || "").trim();

  if (!customerName || !phone || !address || !userId || !userEmail || items.length === 0) {
    return { error: "Missing order details" };
  }

  const sanitizedItems = items.map(item => {
    const price = Number(item.price) || 0;
    const qty = Number(item.qty) || 0;
    return {
      name: String(item.name || "").trim(),
      price,
      qty,
      itemTotal: price * qty
    };
  }).filter(item => item.name && item.qty > 0);

  if (sanitizedItems.length === 0) {
    return { error: "Order must include at least one valid item" };
  }

  const total = sanitizedItems.reduce((sum, item) => sum + item.itemTotal, 0);
  const timestamp = new Date();

  return {
    id: "ORD" + Date.now(),
    time: timestamp.toLocaleString(),
    isoTime: timestamp.toISOString(),
    customerName,
    userId,
    userEmail,
    phone,
    address,
    total,
    items: sanitizedItems,
    paymentStatus: "Paid",
    source: "SmartBasket Web"
  };
}

function buildUser(payload) {
  const name = String(payload.name || "").trim();
  const email = String(payload.email || "").trim().toLowerCase();
  const password = String(payload.password || "").trim();
  const role = payload.role === "owner" ? "owner" : "customer";

  if (!name || !email || !password) {
    return { error: "Name, email, and password are required" };
  }

  if (!email.includes("@")) {
    return { error: "Enter a valid email address" };
  }

  if (password.length < 4) {
    return { error: "Password must be at least 4 characters" };
  }

  return {
    id: "USR" + Date.now(),
    name,
    email,
    password,
    role,
    createdAt: new Date().toISOString()
  };
}

function handleApi(request, response, pathname) {
  if (request.method === "OPTIONS") {
    sendJson(response, 204, {});
    return;
  }

  if (pathname === "/api/orders" && request.method === "GET") {
    const orders = readOrders();
    sendJson(response, 200, orders);
    return;
  }

  if (pathname === "/api/orders" && request.method === "POST") {
    collectBody(request)
      .then(payload => {
        const order = buildOrder(payload);
        if (order.error) {
          sendJson(response, 400, order);
          return;
        }

        const orders = readOrders();
        orders.unshift(order);
        writeOrders(orders);
        sendJson(response, 201, order);
      })
      .catch(error => {
        sendJson(response, 400, { error: error.message });
      });
    return;
  }

  if (pathname === "/api/orders" && request.method === "DELETE") {
    writeOrders([]);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (pathname === "/api/users/register" && request.method === "POST") {
    collectBody(request)
      .then(payload => {
        const nextUser = buildUser(payload);
        if (nextUser.error) {
          sendJson(response, 400, nextUser);
          return;
        }

        const users = readUsers();
        const alreadyExists = users.some(user => user.email === nextUser.email);
        if (alreadyExists) {
          sendJson(response, 409, { error: "Account already exists with this email" });
          return;
        }

        if (nextUser.role === "owner") {
          sendJson(response, 403, { error: "Owner accounts can only be created by the system" });
          return;
        }

        users.push(nextUser);
        writeUsers(users);
        sendJson(response, 201, { ok: true, user: sanitizeUser(nextUser) });
      })
      .catch(error => {
        sendJson(response, 400, { error: error.message });
      });
    return;
  }

  if (pathname === "/api/owner/setup" && request.method === "POST") {
    collectBody(request)
      .then(payload => {
        const nextOwner = buildUser({
          name: payload.name || "SmartBasket Owner",
          email: payload.email,
          password: payload.password,
          role: "owner"
        });
        if (nextOwner.error) {
          sendJson(response, 400, nextOwner);
          return;
        }

        const users = readUsers();
        const customers = users.filter(user => user.role !== "owner");
        const emailUsedByCustomer = customers.some(user => user.email === nextOwner.email);

        if (emailUsedByCustomer) {
          sendJson(response, 409, { error: "This email already belongs to a customer account" });
          return;
        }

        const existingOwner = users.find(user => user.role === "owner");
        const ownerToSave = {
          ...nextOwner,
          id: existingOwner ? existingOwner.id : nextOwner.id,
          createdAt: existingOwner ? existingOwner.createdAt : nextOwner.createdAt
        };

        writeUsers([...customers, ownerToSave]);
        sendJson(response, 200, {
          ok: true,
          message: existingOwner ? "Owner account updated" : "Owner account created",
          user: sanitizeUser(ownerToSave)
        });
      })
      .catch(error => {
        sendJson(response, 400, { error: error.message });
      });
    return;
  }

  if (pathname === "/api/users/login" && request.method === "POST") {
    collectBody(request)
      .then(payload => {
        const email = String(payload.email || "").trim().toLowerCase();
        const password = String(payload.password || "").trim();
        const users = readUsers();
        const user = users.find(entry => entry.email === email && entry.password === password);

        if (!user) {
          sendJson(response, 401, { error: "Invalid email or password" });
          return;
        }

        sendJson(response, 200, { ok: true, user: sanitizeUser(user) });
      })
      .catch(error => {
        sendJson(response, 400, { error: error.message });
      });
    return;
  }

  if (pathname === "/api/users" && request.method === "GET") {
    const users = readUsers().map(sanitizeUser);
    sendJson(response, 200, users);
    return;
  }

  if (pathname === "/api/health" && request.method === "GET") {
    sendJson(response, 200, {
      ok: true,
      message: "SmartBasket backend is running"
    });
    return;
  }

  sendJson(response, 404, { error: "API route not found" });
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname.startsWith("/api/")) {
    handleApi(request, response, pathname);
    return;
  }

  let filePath = path.join(FRONTEND_DIR, pathname === "/" ? "index.html" : pathname);

  if (!filePath.startsWith(FRONTEND_DIR)) {
    response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Forbidden");
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (!error && stats.isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }
    sendFile(response, filePath);
  });
});

ensureStorage();
server.on("error", error => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use.`);
    console.error("Close the other server using that port, or run the app on another port.");
    console.error("Example on PowerShell: $env:PORT=3001; npm run dev");
    process.exit(1);
  }

  console.error("Server failed to start:", error.message);
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`SmartBasket server running at http://localhost:${PORT}`);
});
