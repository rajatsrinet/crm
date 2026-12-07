import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../../models/User.js";

let counter = 0;

export const DEFAULT_PASSWORD = "Passw0rd!";

/** Inserts a user with a bcrypt-hashed password (cost 4 to keep tests fast). */
export const createUser = async ({ roles = ["executive"], password = DEFAULT_PASSWORD, ...rest } = {}) => {
  counter += 1;
  return User.create({
    email: `user${counter}@example.test`,
    name: `User ${counter}`,
    passwordHash: await bcrypt.hash(password, 4),
    roles,
    ...rest,
  });
};

/** Access token shaped exactly like the one authController.loginUser issues. */
export const tokenFor = (user, { expiresIn = "1h", secret = process.env.JWT_SECRET } = {}) =>
  jwt.sign({ id: user._id.toString(), email: user.email, roles: user.roles }, secret, { expiresIn });

export const authHeader = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });
