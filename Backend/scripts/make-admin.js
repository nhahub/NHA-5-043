const db = require("../src/prismaClient");

const User = db.orm.public.User;

async function main() {
  const email = String(process.argv[2] || "").trim().toLowerCase();
  if (!email) throw new Error("Usage: npm run make-admin -- someone@example.com");

  await db.connect();
  const user = await User.first({ email });
  if (!user) throw new Error(`No account with the email ${email}. Sign up first, then run this again.`);
  await User.where({ id: user.id }).update({ role: "ADMIN" });

  console.log(`${user.name} (${user.email}) is now an admin.`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
