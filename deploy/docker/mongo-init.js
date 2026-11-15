// Runs once, on first start of an empty data volume. Creates the application user with
// readWrite on the app database only. Passwords come from the container environment.
const appDb = db.getSiblingDB("baremetal");
appDb.createUser({
  user: "baremetal",
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: "readWrite", db: "baremetal" }],
});
