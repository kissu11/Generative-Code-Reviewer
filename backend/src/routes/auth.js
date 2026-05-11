import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { readJson, writeJson } from "../utils/store.js";

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    { id: user.id, name: user.name, email: user.email },
    process.env.JWT_SECRET || "dev-secret",
    { expiresIn: "7d" }
  );
}

router.post("/signup", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: "Name, email, and password are required" });
  }

  const users = readJson("users");
  const normalizedEmail = email.toLowerCase().trim();
  if (users.some((user) => user.email === normalizedEmail)) {
    return res.status(409).json({ message: "Email is already registered" });
  }

  const user = {
    id: randomUUID(),
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: await bcrypt.hash(password, 10),
    createdAt: new Date().toISOString()
  };

  users.push(user);
  writeJson("users", users);

  res.status(201).json({
    token: signToken(user),
    user: { id: user.id, name: user.name, email: user.email }
  });
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const users = readJson("users");
  const user = users.find((candidate) => candidate.email === String(email || "").toLowerCase().trim());

  if (!user || !(await bcrypt.compare(password || "", user.passwordHash))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  res.json({
    token: signToken(user),
    user: { id: user.id, name: user.name, email: user.email }
  });
});

export default router;
