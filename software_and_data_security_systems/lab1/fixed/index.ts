import zod from "zod";
import * as loadash from "lodash";
import path from "node:path";

const config = {
  port: process.env.PORT || 3000,
  env: process.env.NODE_ENV || "development",
};

/**
 * =============================================================================
 * First vulnerability: Cross-Site Scripting (XSS)
 * =============================================================================
 */

const DtoQueryRootSchema = zod.object({
  name: zod.string(),
});

/**
 * Example xss attach:
 * - http://localhost:3000/?name=<script>alert('XSS')</script>
 * - http://localhost:3000/?name=<img src=x onerror="alert('XSS');alert(`your cookies ${document.cookie}`);">>
 */
const endpointRoot = async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const dto = await DtoQueryRootSchema.safeParseAsync(
    Object.fromEntries(searchParams),
  );
  if (!dto.success) {
    return new Response(`Invalid query parameters ${dto.error.message}`, {
      status: 400,
    });
  }

  const name = loadash.capitalize(dto.data.name);
  const sanitizedName = loadash.escape(name);
  return new Response(`<h1>Hello, ${sanitizedName}!</h1>`, {
    headers: { "Content-Type": "text/html" },
  });
};

/**
 * =============================================================================
 * Second vulnerability: Path Traversal
 * =============================================================================
 */

const DtoQueryFileSchema = zod.object({
  filename: zod.string(),
});

/**
 * Path traversal attack example:
 * - http://localhost:3000/file?filename=../../etc/passwd
 */
const endpointFile = async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const dto = await DtoQueryFileSchema.safeParseAsync(
    Object.fromEntries(searchParams),
  );
  if (!dto.success) {
    return new Response(`Invalid query parameters ${dto.error.message}`, {
      status: 400,
    });
  }
  const { filename } = dto.data;
  try {
    const sanitizedFileName = path.basename(filename);
    const file = Bun.file(sanitizedFileName);
    return new Response(file, {
      headers: { "Content-Type": "text/plain" },
    });
  } catch (error) {
    console.error("Error reading file:", error);
    return new Response("File not found", { status: 404 });
  }
};

const server = Bun.serve({
  port: config.port,
  development: config.env === "development",
  routes: {
    "/": async (req) => {
      try {
        const response = await endpointRoot(req);
        return response;
      } catch (error) {
        console.error("Error in endpointRoot:", error);
        return new Response("Internal Server Error", { status: 500 });
      }
    },
    "/file": async (req) => {
      try {
        const response = await endpointFile(req);
        return response;
      } catch (error) {
        console.error("Error in endpointFile:", error);
        return new Response("Internal Server Error", { status: 500 });
      }
    },
  },
  fetch(_req) {
    return new Response("Not Found", { status: 404 });
  },
});

console.log(`Server running at ${server.url}`);
