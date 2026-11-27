import { PrismaClient, UserRole } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

export const CANONICAL_GENRES = [
  { name: 'Fiction', slug: 'fiction', sortOrder: 1 },
  { name: 'Literary Fiction', slug: 'literary-fiction', sortOrder: 2 },
  { name: 'Mystery & Thriller', slug: 'mystery-thriller', sortOrder: 3 },
  { name: 'Science Fiction', slug: 'science-fiction', sortOrder: 4 },
  { name: 'Fantasy', slug: 'fantasy', sortOrder: 5 },
  { name: 'Romance', slug: 'romance', sortOrder: 6 },
  { name: 'Historical Fiction', slug: 'historical-fiction', sortOrder: 7 },
  { name: 'Horror', slug: 'horror', sortOrder: 8 },
  { name: 'Young Adult', slug: 'young-adult', sortOrder: 9 },
  { name: "Children's", slug: 'childrens', sortOrder: 10 },
  { name: 'Classics', slug: 'classics', sortOrder: 11 },
  { name: 'Poetry', slug: 'poetry', sortOrder: 12 },
  { name: 'Drama & Plays', slug: 'drama-plays', sortOrder: 13 },
  { name: 'Graphic Novels & Comics', slug: 'graphic-novels-comics', sortOrder: 14 },
  { name: 'Biography & Memoir', slug: 'biography-memoir', sortOrder: 15 },
  { name: 'History', slug: 'history', sortOrder: 16 },
  { name: 'Philosophy', slug: 'philosophy', sortOrder: 17 },
  { name: 'Religion & Spirituality', slug: 'religion-spirituality', sortOrder: 18 },
  { name: 'Science & Nature', slug: 'science-nature', sortOrder: 19 },
  { name: 'Self-Help', slug: 'self-help', sortOrder: 20 },
  { name: 'Business & Economics', slug: 'business-economics', sortOrder: 21 },
  { name: 'Art & Design', slug: 'art-design', sortOrder: 22 },
  { name: 'Cooking', slug: 'cooking', sortOrder: 23 },
  { name: 'Travel', slug: 'travel', sortOrder: 24 },
  { name: 'Essays', slug: 'essays', sortOrder: 25 },
  { name: 'Other', slug: 'other', sortOrder: 26 },
];

async function main() {
  console.log('Seeding canonical genres...');
  for (const g of CANONICAL_GENRES) {
    await prisma.genre.upsert({
      where: { slug: g.slug },
      update: { name: g.name, sortOrder: g.sortOrder },
      create: { name: g.name, slug: g.slug, sortOrder: g.sortOrder },
    });
  }
  console.log(`Seeded ${CANONICAL_GENRES.length} genres.`);

  // Admin user seed if specified in environment
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (adminEmail && adminPassword) {
    console.log(`Ensuring admin user: ${adminEmail}`);
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.upsert({
      where: { email: adminEmail.toLowerCase() },
      update: {
        role: UserRole.ADMIN,
      },
      create: {
        username: 'admin',
        displayName: 'Platform Admin',
        email: adminEmail.toLowerCase(),
        passwordHash,
        role: UserRole.ADMIN,
        ageConfirmedAt: new Date(),
      },
    });
    console.log('Admin user verified.');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
