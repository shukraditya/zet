import { prisma } from "./index.js";
import bcrypt from "bcrypt";

async function main() {
  // Seed candidate
  const passwordHash = await bcrypt.hash("password123", 12);
  const candidate = await prisma.candidate.upsert({
    where: { email: "candidate@zet.com" },
    update: {},
    create: {
      email: "candidate@zet.com",
      passwordHash,
    },
  });

  // Seed application
  await prisma.application.upsert({
    where: { id: "00000000-0000-0000-0000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-0000-0000-000000000001",
      candidateId: candidate.id,
      status: "APPLIED",
    },
  });

  // Seed 5 MCQ questions
  const questions = [
    {
      text: "What is the time complexity of binary search?",
      options: ["O(n)", "O(log n)", "O(n log n)", "O(1)"],
      correctOptionIndex: 1,
    },
    {
      text: "Which data structure uses LIFO?",
      options: ["Queue", "Stack", "Heap", "Tree"],
      correctOptionIndex: 1,
    },
    {
      text: "What does ACID stand for in databases?",
      options: [
        "Atomicity, Consistency, Isolation, Durability",
        "Availability, Consistency, Integrity, Durability",
        "Atomicity, Concurrency, Isolation, Distribution",
        "Aggregation, Consistency, Isolation, Durability",
      ],
      correctOptionIndex: 0,
    },
    {
      text: "Which HTTP method is idempotent?",
      options: ["POST", "PATCH", "PUT", "DELETE"],
      correctOptionIndex: 2,
    },
    {
      text: "What is the primary purpose of Redis?",
      options: [
        "Relational data storage",
        "In-memory data structure store",
        "File system caching",
        "Graph database",
      ],
      correctOptionIndex: 1,
    },
  ];

  for (const q of questions) {
    await prisma.question.create({
      data: q,
    });
  }

  console.log("Seeded database successfully");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
