import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Production seed started. No sample catalog data is created.");
  // In production, item catalog and user accounts should be imported from verified sources
  // or managed through admin workflows rather than seeding sample data.
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
