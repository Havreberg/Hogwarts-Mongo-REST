require('dotenv').config();

const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const { seedBooks } = require('../src/repositories/bookRepository');

const initialBooks = [
  {
    title: 'Advanced Potion-Making',
    author: 'Libatius Borage',
    status: 'available',
  },
  {
    title: 'Hogwarts: A History',
    author: 'Bathilda Bagshot',
    status: 'available',
  },
  {
    title: 'The Standard Book of Spells',
    author: 'Miranda Goshawk',
    status: 'available',
  },
];

async function seedInitialBooks() {
  return seedBooks(initialBooks);
}

async function run() {
  try {
    await connectDatabase(process.env.MONGODB_URI);
    await seedInitialBooks();
    console.info(`Seeded ${initialBooks.length} initial books.`);
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  run().catch((error) => {
    console.error('Unable to seed books:', error);
    process.exitCode = 1;
  });
}

module.exports = { initialBooks, seedInitialBooks };
