// A stand-in for Supabase, for trying the whole site without a real project.
// It runs the real migrations and access rules in an in-memory Postgres and
// answers the parts of the Supabase API that this site uses. Never deploy it.
import { createHmac, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import { createDatabase, userIds } from "./db/harness.ts";

const port = Number(process.env.STAND_IN_PORT ?? 3102);
const SERVICE = "stand-in-secret";
const base = `http://localhost:${port}`;
const db = await createDatabase({ seed: true });
await db.exec("alter table auth.users add column if not exists password text default 'stand-in-password'");
await db.exec("grant all on all tables in schema public to service_role; grant all on all sequences in schema public to service_role; grant execute on all functions in schema public to service_role");
const files = new Map<string, { bytes: Buffer; type: string }>();
const factors = new Map<string, { id: string; verified: boolean }>(
  Object.values(userIds).filter((id) => id !== userIds.no_role).map((id) => [id, { id: randomUUID(), verified: true }]),
);

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = (sub: string, email: string, aal: string) => {
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, email, aal, role: "authenticated", aud: "authenticated", session_id: sub, iat: now, exp: now + 3600 })}`;
  return `${head}.${createHmac("sha256", SERVICE).update(head).digest("base64url")}`;
};
const claimsOf = (jwt: string) => {
  const [head, body, signature] = jwt.split(".");
  if (!signature || createHmac("sha256", SERVICE).update(`${head}.${body}`).digest("base64url") !== signature) return null;
  return JSON.parse(Buffer.from(body, "base64url").toString());
};
const userOf = async (id: string) => {
  const { rows } = await db.query<{ email: string }>("select email from auth.users where id = $1", [id]);
  const factor = factors.get(id);
  return {
    id, email: rows[0]?.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString(),
    factors: factor ? [{ id: factor.id, factor_type: "totp", status: factor.verified ? "verified" : "unverified", created_at: "", updated_at: "" }] : [],
  };
};
const session = async (id: string, aal: string) => {
  const user = await userOf(id);
  return { access_token: token(id, user.email, aal), refresh_token: `${id}:${aal}`, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
};

const name = (value: string) => {
  if (!/^[a-z_]+$/.test(value)) throw Object.assign(new Error(`bad name ${value}`), { code: "PGRST100" });
  return `"${value}"`;
};
function condition(column: string, raw: string, args: unknown[]): string {
  const [, operator, value] = /^([a-z]+)\.([\s\S]*)$/.exec(raw)!;
  const cast = { eq: "=", gte: ">=", lt: "<", ilike: "ilike" }[operator];
  if (operator === "in") {
    args.push(value.slice(1, -1).split(",").map((item) => item.replace(/^"|"$/g, "")));
    return `${name(column)}::text = any($${args.length})`;
  }
  if (operator === "cs") {
    args.push(value);
    return `${name(column)} @> $${args.length}::text[]`;
  }
  args.push(operator === "ilike" ? value.replaceAll("*", "%") : value);
  if (operator === "ilike") return `${name(column)}::text ilike $${args.length}`;
  return `${name(column)} ${cast} $${args.length}`;
}

async function rest(request: IncomingMessage, url: URL, body: Buffer) {
  const bearer = (request.headers.authorization ?? "").replace("Bearer ", "");
  const service = request.headers.apikey === SERVICE;
  const claims = service ? null : claimsOf(bearer);
  const [, , , first, second] = url.pathname.split("/");
  const params = [...url.searchParams];
  const input = body.length ? JSON.parse(body.toString()) : {};
  const prefer = String(request.headers.prefer ?? "");

  return db.transaction(async (tx) => {
    if (claims) await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await tx.exec(`set local role ${service ? "service_role" : claims ? "authenticated" : "anon"}`);
    const args: unknown[] = [];
    let source = `public.${name(second ?? first)}`;
    const scalar = first === "rpc" && second !== "list_staff" && second !== "record_history";
    if (first === "rpc") {
      const given = request.method === "GET" ? {} : input;
      const list = Object.entries(given).map(([key, value]) => {
        args.push(value);
        return `${name(key)} => $${args.length}${key === "new_roles" ? "::text[]::public.staff_role[]" : key === "period" ? "::interval" : ""}`;
      });
      source += `(${list})`;
      if (scalar) {
        const { rows } = await tx.query<{ result: unknown }>(`select ${source} as result`, args);
        return { status: 200, data: rows[0].result, count: null };
      }
    }
    const where: string[] = [];
    for (const [key, value] of params) {
      if (["select", "order", "limit", "offset", "columns"].includes(key)) continue;
      if (key === "or") {
        where.push(`(${value.slice(1, -1).split(",").map((part) => {
          const dot = part.indexOf(".");
          return condition(part.slice(0, dot), part.slice(dot + 1), args);
        }).join(" or ")})`);
      } else where.push(condition(key, value, args));
    }
    const filter = where.length ? ` where ${where.join(" and ")}` : "";
    const select = (url.searchParams.get("select") ?? "*").match(/[^,(]+(\([^)]*\))?/g)!.map((part) => {
      const embed = /^program:programs\((.*)\)$/.exec(part);
      if (embed) return `(select to_jsonb(p) from (select ${embed[1].split(",").map(name)} from public.programs where id = t.program_id) p) as program`;
      if (part === "*") return "*";
      const [alias, column] = part.includes(":") ? part.split(":") : [part, part];
      return `${name(column)} as ${name(alias)}`;
    }).join(", ");

    if (request.method === "GET" || request.method === "HEAD" || first === "rpc") {
      let count: number | null = null;
      if (prefer.includes("count=exact")) count = Number((await tx.query<{ n: string }>(`select count(*) n from ${source} t${filter}`, args)).rows[0].n);
      const order = params.filter(([key]) => key === "order").flatMap(([, value]) => value.split(",")).map((part) => {
        const [column, ...rest] = part.split(".");
        return `${name(column)} ${rest.includes("desc") ? "desc" : "asc"} nulls last`;
      });
      const [limit, offset] = [url.searchParams.get("limit"), url.searchParams.get("offset")].map((n) => (n ? Number(n) : null));
      const { rows } = await tx.query(`select ${select} from ${source} t${filter}${order.length ? ` order by ${order}` : ""}${limit != null ? ` limit ${limit}` : ""}${offset ? ` offset ${offset}` : ""}`, args);
      return { status: 200, data: rows, count };
    }
    const types = Object.fromEntries((await tx.query<{ a: string; t: string }>(
      "select attname a, format_type(atttypid, null) t from pg_attribute where attrelid = $1::regclass and attnum > 0", [`public.${first}`])).rows.map(({ a, t }) => [a, t]));
    const put = (key: string, value: unknown) => {
      args.push(value !== null && typeof value === "object" && !Array.isArray(value) ? JSON.stringify(value) : value);
      return `$${args.length}::${types[key].endsWith("[]") ? types[key] : "text"}${types[key].endsWith("[]") ? "" : `::${types[key]}`}`;
    };
    const text = (value: unknown) => (typeof value === "boolean" || typeof value === "number" ? String(value) : value);
    let sql: string;
    if (request.method === "POST") {
      const keys = Object.keys(input);
      sql = `insert into ${source} (${keys.map(name)}) values (${keys.map((key) => put(key, text(input[key])))})`;
    } else if (request.method === "PATCH") {
      sql = `update ${source} set ${Object.entries(input).map(([key, value]) => `${name(key)} = ${put(key, text(value))}`)}${filter}`;
    } else sql = `delete from ${source}${filter}`;
    const returning = prefer.includes("return=representation");
    const { rows } = await tx.query(`${sql}${returning ? ` returning ${select}` : ""}`, args);
    return { status: returning ? 200 : 204, data: returning ? rows : undefined, count: null };
  });
}

async function auth(request: IncomingMessage, url: URL, body: Buffer): Promise<[number, unknown]> {
  const input = body.length ? JSON.parse(body.toString()) : {};
  const path = url.pathname.replace("/auth/v1", "");
  if (path === "/token") {
    if (url.searchParams.get("grant_type") === "refresh_token") {
      const [id, aal] = input.refresh_token.split(":");
      return [200, await session(id, aal)];
    }
    const { rows } = await db.query<{ id: string }>("select id from auth.users where email = $1 and password = $2", [input.email, input.password]);
    return rows[0] ? [200, await session(rows[0].id, "aal1")] : [400, { error_code: "invalid_credentials", msg: "Invalid login credentials" }];
  }
  if (path === "/recover") return [200, {}];
  if (request.headers.apikey === SERVICE && path === "/invite") {
    const { rows } = await db.query("select 1 from auth.users where email = $1", [input.email]);
    if (rows.length) return [422, { error_code: "email_exists", msg: "Already registered" }];
    const id = randomUUID();
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, input.email]);
    return [200, await userOf(id)];
  }
  const admin = /^\/admin\/users\/([^/]+)\/factors(?:\/(.+))?$/.exec(path);
  if (request.headers.apikey === SERVICE && admin) {
    if (request.method === "DELETE") factors.delete(admin[1]);
    return [200, admin[2] ? { id: admin[2] } : (await userOf(admin[1])).factors];
  }
  const claims = claimsOf((request.headers.authorization ?? "").replace("Bearer ", ""));
  if (!claims) return [401, { error_code: "bad_jwt", msg: "invalid JWT" }];
  if (path === "/logout") return [204, undefined];
  if (path === "/user") {
    if (request.method === "PUT" && input.password) {
      if (factors.get(claims.sub)?.verified && claims.aal !== "aal2") return [401, { error_code: "insufficient_aal", msg: "AAL2 required" }];
      await db.query("update auth.users set password = $1 where id = $2", [input.password, claims.sub]);
    }
    return [200, await userOf(claims.sub)];
  }
  if (path === "/factors") {
    const id = randomUUID();
    factors.set(claims.sub, { id, verified: false });
    return [200, { id, type: "totp", totp: { qr_code: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'><path d='M0 0h5v5H0z'/></svg>", secret: "STANDINSECRET", uri: "" } }];
  }
  if (path.endsWith("/challenge")) return [200, { id: randomUUID(), type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 }];
  if (path.endsWith("/verify")) {
    if (input.code !== "123456") return [422, { error_code: "mfa_verification_failed", msg: "Invalid TOTP code" }];
    factors.set(claims.sub, { ...factors.get(claims.sub)!, verified: true });
    return [200, await session(claims.sub, "aal2")];
  }
  if (request.method === "DELETE") {
    factors.delete(claims.sub);
    return [200, { id: path.split("/").at(-1) }];
  }
  return [404, { msg: "not found" }];
}

createServer(async (request, response) => {
  const url = new URL(request.url!, base);
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const body = Buffer.concat(chunks);
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const json = (status: number, data?: unknown, headers = {}) => {
    response.writeHead(status, { "content-type": "application/json", ...cors, ...headers });
    response.end(data === undefined ? undefined : JSON.stringify(data));
  };
  try {
    if (request.method === "OPTIONS") return json(204);
    if (url.pathname.startsWith("/auth/v1")) return json(...(await auth(request, url, body)));
    if (url.pathname.startsWith("/storage/v1")) {
      const path = decodeURIComponent(url.pathname.replace("/storage/v1/object/", ""));
      const service = request.headers.apikey === SERVICE;
      const signed = /^(upload\/)?sign\/(.+)$/.exec(path);
      if (signed) {
        const key = signed[2];
        if (request.method === "POST" && service) {
          return signed[1] ? json(200, { url: `/object/upload/sign/${key}?token=ok` }) : json(200, { signedURL: `/object/sign/${key}?token=ok` });
        }
        if (url.searchParams.get("token") !== "ok") return json(400, { message: "no token" });
        if (request.method === "PUT") {
          if (files.has(key)) return json(409, { message: "exists" });
          files.set(key, { bytes: body, type: String(request.headers["content-type"]) });
          return json(200, { Key: key });
        }
        const file = files.get(key);
        if (!file) return json(404, {});
        response.writeHead(200, { "content-type": file.type, ...cors });
        return void response.end(file.bytes);
      }
      const key = path.replace(/^(public|authenticated)\//, "");
      if (request.method === "DELETE") {
        for (const item of JSON.parse(body.toString()).prefixes) files.delete(`${key}/${item}`);
        return json(200, []);
      }
      if (request.method === "GET") {
        const file = files.get(key);
        if (!file || (key.startsWith("archive-private") && !service)) return json(400, { message: "Object not found" });
        response.writeHead(200, { "content-type": file.type });
        return void response.end(file.bytes);
      }
      if (!service) {
        const claims = claimsOf((request.headers.authorization ?? "").replace("Bearer ", ""));
        await db.transaction(async (tx) => {
          await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims ?? {})]);
          await tx.exec("set local role authenticated");
          const [bucket, ...rest] = key.split("/");
          await tx.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, rest.join("/")]);
        });
      }
      files.set(key, { bytes: body, type: String(request.headers["content-type"]) });
      return json(200, { Key: key, Id: randomUUID() });
    }
    const { status, data, count } = await rest(request, url, body);
    const single = String(request.headers.accept).includes("vnd.pgrst.object");
    const range = count === null ? {} : { "content-range": `0-0/${count}` };
    if (single && Array.isArray(data)) {
      if (data.length !== 1) return json(406, { code: "PGRST116", message: "not one row", details: `The result contains ${data.length} rows` });
      return json(status, data[0], range);
    }
    json(status, data, range);
  } catch (error) {
    const { code, message } = error as { code?: string; message: string };
    if (process.env.STAND_IN_LOG) console.error(request.method, request.url, code, message);
    json(code === "42501" ? 403 : 400, { code, message, details: null, hint: null });
  }
}).listen(port, () => console.log(`Supabase stand-in on ${base}`));
