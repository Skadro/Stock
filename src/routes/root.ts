// External libs
import fs from "fs";
import path from "path";
import express, { Router, Request, Response } from "express";

// Internal libs
import { User } from "../utils/Structures";

declare module "express-session" {
  interface SessionData {
    user: User;
  }
}

/**
 * Root router
 *
 * `/`: GET
 *
 * `/robots.txt`: GET
 */
const router: Router = express.Router({ caseSensitive: true });

router.get("/", (req: Request, res: Response) => {
  res.redirect(
    req.session.user ? `/user/${req.session.user.username}` : "/login",
  );
});

router.get("/robots.txt", (_req: Request, res: Response) => {
  const robotsFilePath: string = path.resolve("./views/robots.txt");

  if (fs.existsSync(robotsFilePath)) {
    const robots: string = fs.readFileSync(robotsFilePath, "ascii");

    if (robots.length > 0) res.type("text/plain").send(robots).end();
    else res.status(404).end();
  } else res.status(404).end();
});

export default router;
