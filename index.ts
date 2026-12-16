
interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SETUP_SECRET?: string;
}

type User = {
  id: string;
  full_name: string;
  username: string;
  role: "owner" | "sales_representative";
};

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...headers,
    },
  });

const error = (message: string, status = 400) =>
  json({ error: message }, status);

function uuid() {
  return crypto.randomUUID();
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );

  return bytesToHex(new Uint8Array(digest));
}

async function hashPassword(
  password: string,
  salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)))
) {
  try {
    console.log("HASH STEP 1: Starting password hashing");

    const encodedPassword = new TextEncoder().encode(password);

    const key = await crypto.subtle.importKey(
      "raw",
      encodedPassword,
      { name: "PBKDF2" },
      false,
      ["deriveBits"]
    );

    console.log("HASH STEP 2: Password key imported");

    const saltBytes = new TextEncoder().encode(salt);

    const bits = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: saltBytes,
        iterations: 100000,
        hash: "SHA-256",
      },
      key,
      256
    );

    console.log("HASH STEP 3: Password hash generated");

    return `${salt}:${bytesToHex(new Uint8Array(bits))}`;
  } catch (err) {
    const details =
      err instanceof Error
        ? `${err.name}: ${err.message}\n${err.stack}`
        : String(err);

    console.error("HASH PASSWORD FAILURE:", details);

    throw err;
  }
}

async function verifyPassword(password: string, stored: string) {
  const [salt, expected] = stored.split(":");

  if (!salt || !expected) return false;

  const actual = await hashPassword(password, salt);

  return actual.split(":")[1] === expected;
}

function cookie(name: string, value: string, maxAge: number) {
  return `${name}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

function getCookie(request: Request, name: string) {
  const value = request.headers.get("Cookie") || "";

  const part = value
    .split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(`${name}=`));

  return part?.slice(name.length + 1);
}

async function getUser(
  request: Request,
  env: Env
): Promise<User | null> {
  const token = getCookie(request, "merch_session");

  if (!token) return null;

  const tokenHash = await sha256(token);

  const row = await env.DB.prepare(`
    SELECT o.id, o.full_name, o.username, o.role
    FROM sessions s
    JOIN sales_representatives o ON o.id = s.sales_representative_id
    WHERE s.token_hash = ?
      AND s.expires_at > datetime('now')
      AND o.is_active = 1
  `)
    .bind(tokenHash)
    .first<User>();

  return row || null;
}

async function requireUser(
  request: Request,
  env: Env
): Promise<{ user: User } | { response: Response }> {
  const user = await getUser(request, env);

  return user
    ? { user }
    : { response: error("Please sign in.", 401) };
}

async function handleApi(
  request: Request,
  env: Env
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  // HEALTH CHECK
  if (path === "/api/health" && method === "GET") {
    return json({
      ok: true,
      app: "Merchandise Manager",
      database: "configured",
    });
  }

  // INITIAL SETUP STATUS
  if (path === "/api/setup/status" && method === "GET") {
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM sales_representatives WHERE role = 'owner'"
    ).first<{ count: number }>();

    return json({
      needsInitialOwner: (row?.count || 0) === 0,
    });
  }

  // CREATE INITIAL OWNER ACCOUNT
  if (path === "/api/setup/initial-owner" && method === "POST") {
    if (!env.SETUP_SECRET) {
      return error(
        "Initial setup is not enabled. Ask the deployment administrator to configure SETUP_SECRET.",
        403
      );
    }

    const body = await request.json().catch(() => null) as {
      setupSecret?: string;
      fullName?: string;
      username?: string;
      password?: string;
    } | null;

    if (!body || body.setupSecret !== env.SETUP_SECRET) {
      return error("Invalid setup code.", 403);
    }

    if (
      !body.fullName?.trim() ||
      !body.username?.trim() ||
      !body.password ||
      body.password.length < 12
    ) {
      return error(
        "Enter your name, username and a password of at least 12 characters."
      );
    }

    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(body.username.trim())) {
      return error(
        "Username must be 3-32 characters and contain only letters, numbers, dots, underscores or hyphens."
      );
    }

    const count = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM sales_representatives WHERE role = 'owner'"
    ).first<{ count: number }>();

    if ((count?.count || 0) > 0) {
      return error(
        "The initial owner account has already been created.",
        409
      );
    }

    const id = uuid();
    const passwordHash = await hashPassword(body.password);

    try {
      await env.DB.prepare(
        "INSERT INTO sales_representatives (id, full_name, username, password_hash, role) VALUES (?, ?, ?, ?, 'owner')"
      )
        .bind(
          id,
          body.fullName.trim(),
          body.username.trim(),
          passwordHash
        )
        .run();
    } catch {
      return error(
        "Unable to create the Owner account. Check whether the username is already in use.",
        409
      );
    }

    return json(
      {
        ok: true,
        message: "Owner account created. You can now sign in.",
      },
      201
    );
  }

  // LOGIN
  if (path === "/api/auth/login" && method === "POST") {
    const body = await request.json().catch(() => null) as {
      username?: string;
      password?: string;
    } | null;

    if (!body?.username || !body.password) {
      return error("Enter your username and password.");
    }

    const sales_representative = await env.DB.prepare(
      "SELECT id, full_name, username, password_hash, role FROM sales_representatives WHERE username = ? COLLATE NOCASE AND is_active = 1"
    )
      .bind(body.username.trim())
      .first<{
        id: string;
        full_name: string;
        username: string;
        password_hash: string;
        role: "owner" | "sales_representative";
      }>();

    if (
      !sales_representative ||
      !(await verifyPassword(body.password, sales_representative.password_hash))
    ) {
      return error("Incorrect username or password.", 401);
    }

    const token = bytesToHex(
      crypto.getRandomValues(new Uint8Array(32))
    );

    const tokenHash = await sha256(token);

    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000
    ).toISOString();

    await env.DB.prepare(
      "INSERT INTO sessions (id, sales_representative_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
    )
      .bind(uuid(), sales_representative.id, tokenHash, expiresAt)
      .run();

    return json(
      {
        user: {
          id: sales_representative.id,
          full_name: sales_representative.full_name,
          username: sales_representative.username,
          role: sales_representative.role,
        },
      },
      200,
      {
        "set-cookie": cookie(
          "merch_session",
          token,
          7 * 24 * 60 * 60
        ),
      }
    );
  }

  // LOGOUT
  if (path === "/api/auth/logout" && method === "POST") {
    const token = getCookie(request, "merch_session");

    if (token) {
      await env.DB.prepare(
        "DELETE FROM sessions WHERE token_hash = ?"
      )
        .bind(await sha256(token))
        .run();
    }

    return json(
      { ok: true },
      200,
      { "set-cookie": cookie("merch_session", "", 0) }
    );
  }

  // CURRENT USER
  if (path === "/api/auth/me" && method === "GET") {
    const user = await getUser(request, env);

    return user
      ? json({ user })
      : error("Not signed in.", 401);
  }

  // AUTHENTICATION REQUIRED FOR REMAINING ROUTES
  const auth = await requireUser(request, env);

  if ("response" in auth) {
    return auth.response;
  }

  const user = auth.user;

  // OWNER ACCOUNT: CHANGE USERNAME AND/OR PASSWORD
  if (path === "/api/account" && method === "PATCH") {
    if (user.role !== "owner") {
      return error("Owner access required.", 403);
    }

    const body = await request.json().catch(() => null) as {
      currentPassword?: string;
      newUsername?: string;
      newPassword?: string;
    } | null;

    if (!body || !body.currentPassword) {
      return error("Enter your current password.");
    }

    const newUsername = body.newUsername?.trim();
    const newPassword = body.newPassword;

    if (!newUsername && !newPassword) {
      return error("Enter a new username or password.");
    }

    if (
      newUsername &&
      !/^[a-zA-Z0-9._-]{3,32}$/.test(newUsername)
    ) {
      return error(
        "Username must be 3-32 characters and contain only letters, numbers, dots, underscores or hyphens."
      );
    }

    if (newPassword && newPassword.length < 12) {
      return error(
        "New password must contain at least 12 characters."
      );
    }

    const account = await env.DB.prepare(
      "SELECT password_hash FROM sales_representatives WHERE id = ? AND role = 'owner' AND is_active = 1"
    )
      .bind(user.id)
      .first<{ password_hash: string }>();

    if (
      !account ||
      !(await verifyPassword(
        body.currentPassword,
        account.password_hash
      ))
    ) {
      return error("Your current password is incorrect.", 401);
    }

    const passwordHash = newPassword
      ? await hashPassword(newPassword)
      : null;

    try {
      if (newUsername && passwordHash) {
        await env.DB.prepare(
          "UPDATE sales_representatives SET username = ?, password_hash = ? WHERE id = ? AND role = 'owner'"
        )
          .bind(newUsername, passwordHash, user.id)
          .run();
      } else if (newUsername) {
        await env.DB.prepare(
          "UPDATE sales_representatives SET username = ? WHERE id = ? AND role = 'owner'"
        )
          .bind(newUsername, user.id)
          .run();
      } else if (passwordHash) {
        await env.DB.prepare(
          "UPDATE sales_representatives SET password_hash = ? WHERE id = ? AND role = 'owner'"
        )
          .bind(passwordHash, user.id)
          .run();
      }
    } catch {
      return error("That username is already in use.", 409);
    }

    if (newPassword) {
      await env.DB.prepare(
        "DELETE FROM sessions WHERE sales_representative_id = ?"
      )
        .bind(user.id)
        .run();

      return json(
        {
          ok: true,
          message: "Account updated. Please sign in again.",
        },
        200,
        {
          "set-cookie": cookie("merch_session", "", 0),
        }
      );
    }

    return json({
      ok: true,
      message: "Username updated successfully.",
    });
  }

  // LOCATIONS
  if (path === "/api/locations" && method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT id, name FROM pitching_locations WHERE is_active = 1 ORDER BY name"
    ).all();

    return json({ locations: results });
  }

  // EVENTS: VIEW ALL EVENTS
  if (path === "/api/events" && method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT id, name, event_year, is_active FROM events ORDER BY event_year DESC, name"
    ).all();

    return json({ events: results });
  }

  // EVENT MANAGEMENT: VIEW PRICE HISTORY
  if (path === "/api/admin/prices" && method === "GET") {
    if (user.role !== "owner") {
      return error("Owner access required.", 403);
    }

    const eventId = url.searchParams.get("eventId");

    if (!eventId) {
      return error("Choose an event.");
    }

    const event = await env.DB.prepare(
      "SELECT id, name, event_year FROM events WHERE id = ?"
    )
      .bind(eventId)
      .first();

    if (!event) {
      return error("Event not found.", 404);
    }

    const { results } = await env.DB.prepare(`
      SELECT
        ep.id,
        ep.size,
        ep.price_minor,
        ep.currency,
        ep.effective_from,
        org.full_name AS set_by
      FROM event_prices ep
      JOIN sales_representatives org ON org.id = ep.set_by
      WHERE ep.event_id = ?
      ORDER BY ep.effective_from DESC, ep.rowid DESC
    `)
      .bind(eventId)
      .all();

    return json({
      event,
      prices: results,
    });
  }

  // VIEW ORDERS
  if (path === "/api/orders" && method === "GET") {
    const eventId = url.searchParams.get("eventId");
    const isHead = user.role === "owner";

    const query = `
      SELECT o.id, o.student_name, o.phone_number,
             o.registration_number, o.department,
             o.study_year, o.size, o.quantity,
             o.unit_price_minor, o.total_amount_minor,
             o.payment_method, o.created_at,
             org.full_name AS sales_representative,
             loc.name AS pitching_location,
             ts.label AS pitching_time_slot,
             (e.name || ' ' || e.event_year) AS event_name
      FROM orders o
      JOIN sales_representatives org ON org.id = o.sales_representative_id
      JOIN pitching_locations loc ON loc.id = o.pitching_location_id
      JOIN pitching_time_slots ts ON ts.id = o.pitching_time_slot_id
      JOIN events e ON e.id = o.event_id
      WHERE o.deleted_at IS NULL
      ${eventId ? "AND o.event_id = ?" : ""}
      ${isHead ? "" : "AND o.sales_representative_id = ?"}
      ORDER BY o.created_at DESC
      LIMIT 500
    `;

    const statement = env.DB.prepare(query);

    const bound = eventId
      ? (isHead
          ? statement.bind(eventId)
          : statement.bind(eventId, user.id))
      : (isHead
          ? statement
          : statement.bind(user.id));

    const { results } = await bound.all();

    return json({ orders: results });
  }

  // CREATE ORDER
  if (path === "/api/orders" && method === "POST") {
    const body = await request.json().catch(() => null) as
      Record<string, unknown> | null;

    const required = [
      "eventId",
      "studentName",
      "phoneNumber",
      "registrationNumber",
      "department",
      "studyYear",
      "size",
      "quantity",
      "paymentMethod",
      "locationId",
      "timeSlotId",
    ];

    if (
      !body ||
      required.some(
        (key) =>
          body[key] === undefined ||
          body[key] === null ||
          body[key] === ""
      )
    ) {
      return error("Please complete all required fields.");
    }

    if (
      !["XS", "S", "M", "L", "XL", "XXL", "XXXL"].includes(
        String(body.size)
      )
    ) {
      return error("Invalid T-shirt size.");
    }

    const quantity = Number(body.quantity);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 100
    ) {
      return error("Quantity must be between 1 and 100.");
    }

    if (!["Cash", "UPI"].includes(String(body.paymentMethod))) {
      return error("Choose Cash or UPI.");
    }

    const event = await env.DB.prepare(
      "SELECT id FROM events WHERE id = ? AND is_active = 1"
    )
      .bind(body.eventId)
      .first();

    if (!event) {
      return error("This event is not active.", 409);
    }

    const price = await env.DB.prepare(
      `SELECT price_minor
       FROM event_prices
       WHERE event_id = ? AND size = ?
       ORDER BY effective_from DESC, rowid DESC
       LIMIT 1`
    )
      .bind(body.eventId, String(body.size))
      .first<{ price_minor: number }>();

    if (!price) {
      return error(
        "The owner has not configured a price for this event yet.",
        409
      );
    }

    const location = await env.DB.prepare(
      "SELECT id FROM pitching_locations WHERE id = ? AND is_active = 1"
    )
      .bind(body.locationId)
      .first();

    const slot = await env.DB.prepare(
      "SELECT id FROM pitching_time_slots WHERE id = ? AND event_id = ? AND is_active = 1"
    )
      .bind(body.timeSlotId, body.eventId)
      .first();

    if (!location || !slot) {
      return error("Choose a valid pitching location and time slot.");
    }

    const id = uuid();
    const total = price.price_minor * quantity;

    await env.DB.prepare(`
      INSERT INTO orders (
        id, event_id, student_name, phone_number,
        registration_number, department, study_year,
        size, quantity, unit_price_minor, total_amount_minor,
        payment_method, sales_representative_id,
        pitching_location_id, pitching_time_slot_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
      .bind(
        id,
        body.eventId,
        String(body.studentName).trim(),
        String(body.phoneNumber).trim(),
        String(body.registrationNumber).trim(),
        String(body.department).trim(),
        String(body.studyYear),
        String(body.size),
        quantity,
        price.price_minor,
        total,
        String(body.paymentMethod),
        user.id,
        body.locationId,
        body.timeSlotId
      )
      .run();

    await env.DB.prepare(
      "INSERT INTO activity_logs (id, actor_id, action, entity_type, entity_id) VALUES (?, ?, 'CREATE', 'order', ?)"
    )
      .bind(uuid(), user.id, id)
      .run();

    return json(
      { ok: true, orderId: id, totalAmountMinor: total },
      201
    );
  }

  // UPDATE OR DELETE ORDER
  const orderMatch = path.match(/^\/api\/orders\/([a-f0-9-]+)$/i);

  if (
    orderMatch &&
    (method === "PATCH" || method === "DELETE")
  ) {
    const orderId = orderMatch[1];

    const existing = await env.DB.prepare(
      "SELECT id, sales_representative_id FROM orders WHERE id = ? AND deleted_at IS NULL"
    )
      .bind(orderId)
      .first<{ id: string; sales_representative_id: string }>();

    if (!existing) {
      return error("Order not found.", 404);
    }

    if (
      user.role !== "owner" &&
      existing.sales_representative_id !== user.id
    ) {
      return error(
        "You can only modify your own records.",
        403
      );
    }

    if (method === "DELETE") {
      await env.DB.prepare(
        "UPDATE orders SET deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
      )
        .bind(orderId)
        .run();

      await env.DB.prepare(
        "INSERT INTO activity_logs (id, actor_id, action, entity_type, entity_id) VALUES (?, ?, 'DELETE', 'order', ?)"
      )
        .bind(uuid(), user.id, orderId)
        .run();

      return json({ ok: true });
    }

    const body = await request.json().catch(() => null) as
      Record<string, unknown> | null;

    if (!body) {
      return error("Invalid update.");
    }

    if (
      body.size &&
      !["XS", "S", "M", "L", "XL", "XXL", "XXXL"].includes(
        String(body.size)
      )
    ) {
      return error("Invalid T-shirt size.");
    }

    if (
      body.paymentMethod &&
      !["Cash", "UPI"].includes(String(body.paymentMethod))
    ) {
      return error("Invalid payment method.");
    }

    const current = await env.DB.prepare(
      "SELECT * FROM orders WHERE id = ?"
    )
      .bind(orderId)
      .first<Record<string, any>>();

    const size = String(body.size ?? current!.size);
    const quantity = Number(
      body.quantity ?? current!.quantity
    );

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 100
    ) {
      return error("Invalid quantity.");
    }

    const unitPrice = Number(current!.unit_price_minor);

    await env.DB.prepare(`
      UPDATE orders SET
        student_name = ?,
        phone_number = ?,
        registration_number = ?,
        department = ?,
        study_year = ?,
        size = ?,
        quantity = ?,
        total_amount_minor = ?,
        payment_method = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `)
      .bind(
        String(body.studentName ?? current!.student_name),
        String(body.phoneNumber ?? current!.phone_number),
        String(body.registrationNumber ?? current!.registration_number),
        String(body.department ?? current!.department),
        String(body.studyYear ?? current!.study_year),
        size,
        quantity,
        unitPrice * quantity,
        String(body.paymentMethod ?? current!.payment_method),
        orderId
      )
      .run();

    await env.DB.prepare(
      "INSERT INTO activity_logs (id, actor_id, action, entity_type, entity_id) VALUES (?, ?, 'UPDATE', 'order', ?)"
    )
      .bind(uuid(), user.id, orderId)
      .run();

    return json({ ok: true });
  }

  // VIEW SALES REPRESENTATIVES
  if (path === "/api/admin/sales_representatives" && method === "GET") {
    if (user.role !== "owner") {
      return error("Owner access required.", 403);
    }

    const { results } = await env.DB.prepare(
      "SELECT id, full_name, username, role, is_active, created_at FROM sales_representatives ORDER BY full_name"
    ).all();

    return json({ sales_representatives: results });
  }

  // CREATE SALES REPRESENTATIVE
  if (path === "/api/admin/sales_representatives" && method === "POST") {
    if (user.role !== "owner") {
      return error("Owner access required.", 403);
    }

    const body = await request.json().catch(() => null) as {
      fullName?: string;
      username?: string;
      password?: string;
    } | null;

    if (
      !body?.fullName?.trim() ||
      !body.username?.trim() ||
      !body.password ||
      body.password.length < 12
    ) {
      return error(
        "Name, username and a password of at least 12 characters are required."
      );
    }

    const id = uuid();

    try {
      await env.DB.prepare(
        "INSERT INTO sales_representatives (id, full_name, username, password_hash, role) VALUES (?, ?, ?, ?, 'sales_representative')"
      )
        .bind(
          id,
          body.fullName.trim(),
          body.username.trim(),
          await hashPassword(body.password)
        )
        .run();
    } catch {
      return error("That username may already be in use.", 409);
    }

    return json({ ok: true, id }, 201);
  }

  // CREATE EVENT
  if (path === "/api/admin/events" && method === "POST") {
    if (user.role !== "owner") {
      return error("Owner access required.", 403);
    }

    const body = await request.json().catch(() => null) as {
      name?: string;
      eventYear?: number;
      active?: boolean;
    } | null;

    if (
      !body?.name ||
      !["Winter Event", "Summer Event"].includes(body.name) ||
      !Number.isInteger(body.eventYear) ||
      Number(body.eventYear) < 2020 ||
      Number(body.eventYear) > 2100
    ) {
      return error("Enter a valid event and year.");
    }

    const id = uuid();

    try {
      await env.DB.prepare(
        "INSERT INTO events (id, name, event_year, is_active) VALUES (?, ?, ?, ?)"
      )
        .bind(
          id,
          body.name,
          body.eventYear,
          body.active ? 1 : 0
        )
        .run();
    } catch {
      return error(
        "This event already exists for the selected year.",
        409
      );
    }

    await env.DB.prepare(`
      INSERT INTO activity_logs (
        id, actor_id, action, entity_type, entity_id, details_json
      )
      VALUES (?, ?, 'CREATE', 'event', ?, ?)
    `)
      .bind(
        uuid(),
        user.id,
        id,
        JSON.stringify({
          name: body.name,
          eventYear: body.eventYear,
          active: Boolean(body.active),
        })
      )
      .run();

    return json({ ok: true, id }, 201);
  }

  // ACTIVATE OR DEACTIVATE EVENT
  const eventMatch = path.match(
    /^\/api\/admin\/events\/([a-f0-9-]+)$/i
  );

  if (eventMatch && method === "PATCH") {
    if (user.role !== "owner") {
      return error("Owner access required.", 403);
    }

    const eventId = eventMatch[1];

    const body = await request.json().catch(() => null) as {
      active?: boolean;
    } | null;

    if (!body || typeof body.active !== "boolean") {
      return error("Choose a valid event status.");
    }

    const event = await env.DB.prepare(
      "SELECT id FROM events WHERE id = ?"
    )
      .bind(eventId)
      .first();

    if (!event) {
      return error("Event not found.", 404);
    }

    await env.DB.prepare(
      "UPDATE events SET is_active = ? WHERE id = ?"
    )
      .bind(body.active ? 1 : 0, eventId)
      .run();

    await env.DB.prepare(`
      INSERT INTO activity_logs (
        id, actor_id, action, entity_type, entity_id, details_json
      )
      VALUES (?, ?, ?, 'event', ?, ?)
    `)
      .bind(
        uuid(),
        user.id,
        body.active ? "ACTIVATE" : "DEACTIVATE",
        eventId,
        JSON.stringify({ active: body.active })
      )
      .run();

    return json({
      ok: true,
      message: body.active
        ? "Event activated successfully."
        : "Event deactivated successfully.",
    });
  }

  // CONFIGURE ONE PRICE FOR ALL SIZES
  if (path === "/api/admin/prices" && method === "POST") {
    if (user.role !== "owner") {
      return error("Owner access required.", 403);
    }

    const body = await request.json().catch(() => null) as {
      eventId?: string;
      amount?: number;
    } | null;

    if (
      !body?.eventId ||
      !Number.isFinite(body.amount) ||
      Number(body.amount) < 0 ||
      Number(body.amount) > 1000000
    ) {
      return error("Enter a valid event and price.");
    }

    const event = await env.DB.prepare(
      "SELECT id FROM events WHERE id = ?"
    )
      .bind(body.eventId)
      .first();

    if (!event) {
      return error("Event not found.", 404);
    }

    const id = uuid();
    const amountMinor = Math.round(Number(body.amount) * 100);

    await env.DB.prepare(
      `INSERT INTO event_prices
       (id, event_id, size, price_minor, set_by)
       VALUES (?, ?, 'M', ?, ?)`
    )
      .bind(
        id,
        body.eventId,
        amountMinor,
        user.id
      )
      .run();

    await env.DB.prepare(`
      INSERT INTO activity_logs (
        id, actor_id, action, entity_type, entity_id, details_json
      )
      VALUES (?, ?, 'UPDATE_PRICE', 'event_price', ?, ?)
    `)
      .bind(
        uuid(),
        user.id,
        id,
        JSON.stringify({
          eventId: body.eventId,
          amount: Number(body.amount),
          appliesToAllSizes: true,
        })
      )
      .run();

    return json({ ok: true, id }, 201);
  }

  // CONFIGURE PITCHING TIME SLOTS
  if (path === "/api/admin/time-slots" && method === "POST") {
    if (user.role !== "owner") {
      return error("Owner access required.", 403);
    }

    const body = await request.json().catch(() => null) as {
      eventId?: string;
      label?: string;
      startsAt?: string;
      endsAt?: string;
    } | null;

    if (!body?.eventId || !body.label?.trim()) {
      return error(
        "Choose an event and enter a time-slot label."
      );
    }

    const event = await env.DB.prepare(
      "SELECT id FROM events WHERE id = ?"
    )
      .bind(body.eventId)
      .first();

    if (!event) {
      return error("Event not found.", 404);
    }

    const id = uuid();

    try {
      await env.DB.prepare(
        "INSERT INTO pitching_time_slots (id, event_id, label, starts_at, ends_at) VALUES (?, ?, ?, ?, ?)"
      )
        .bind(
          id,
          body.eventId,
          body.label.trim(),
          body.startsAt || null,
          body.endsAt || null
        )
        .run();
    } catch {
      return error(
        "A time slot with this label already exists for this event.",
        409
      );
    }

    return json({ ok: true, id }, 201);
  }

  // OWNER DASHBOARD SUMMARY
  if (path === "/api/admin/summary" && method === "GET") {
    if (user.role !== "owner") {
      return error("Owner access required.", 403);
    }

    const eventId = url.searchParams.get("eventId");

    const where = eventId
      ? "WHERE o.event_id = ? AND o.deleted_at IS NULL"
      : "WHERE o.deleted_at IS NULL";

    const stmt = env.DB.prepare(`
      SELECT
        COUNT(*) AS order_count,
        COALESCE(SUM(quantity), 0) AS shirts_sold,
        COALESCE(SUM(total_amount_minor), 0) AS revenue_minor,
        COALESCE(
          SUM(CASE WHEN payment_method = 'Cash'
              THEN total_amount_minor ELSE 0 END),
          0
        ) AS cash_minor,
        COALESCE(
          SUM(CASE WHEN payment_method = 'UPI'
              THEN total_amount_minor ELSE 0 END),
          0
        ) AS upi_minor
      FROM orders o
      ${where}
    `);

    const summary = await (
      eventId ? stmt.bind(eventId) : stmt
    ).first();

    const bySalesRepresentativeStmt = env.DB.prepare(`
      SELECT
        org.full_name AS sales_representative,
        COUNT(o.id) AS orders,
        COALESCE(SUM(o.quantity), 0) AS shirts_sold,
        COALESCE(SUM(o.total_amount_minor), 0) AS revenue_minor
      FROM sales_representatives org
      LEFT JOIN orders o
        ON o.sales_representative_id = org.id
        AND o.deleted_at IS NULL
        ${eventId ? "AND o.event_id = ?" : ""}
      WHERE org.role = 'sales_representative'
      GROUP BY org.id
      ORDER BY shirts_sold DESC
    `);

    const bySalesRepresentative = await (
      eventId
        ? bySalesRepresentativeStmt.bind(eventId)
        : bySalesRepresentativeStmt
    ).all();

    return json({
      summary,
      bySalesRepresentative: bySalesRepresentative.results,
    });
  }

  return error("API route not found.", 404);
}

export default {
  async fetch(
    request: Request,
    env: Env
  ): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      try {
        return (
          (await handleApi(request, env)) ??
          error("Something went wrong. Please try again.", 500)
        );
      } catch (err) {
        const details =
          err instanceof Error
            ? `${err.name}: ${err.message}\n${err.stack}`
            : String(err);

        console.error("API ERROR DETAILS:", details);

        return error(
          "Something went wrong. Please try again.",
          500
        );
      }
    }

    const assetResponse = await env.ASSETS.fetch(request);

    return (
      assetResponse ??
      new Response("Not found", { status: 404 })
    );
  },
};
