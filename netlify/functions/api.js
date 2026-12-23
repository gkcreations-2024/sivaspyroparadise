const serverless = require("serverless-http");
const { app } = require("../../backend/app");

const handle = serverless(app);

exports.handler = (event, context) => {
  const prefix = "/.netlify/functions/api";
  let path = event.path || "/";
  if (path === prefix || path.startsWith(prefix + "/")) {
    path = "/api" + path.slice(prefix.length);
  } else if (path !== "/api" && !path.startsWith("/api/")) {
    path = "/api" + (path.startsWith("/") ? path : "/" + path);
  }
  return handle({ ...event, path }, context);
};
