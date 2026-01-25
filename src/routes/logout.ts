// External libs
import express, { Router, Request, Response } from "express";

// Internal libs
import { isInDevelopment } from "../utils/Functions";

/**
 * Logout router
 *
 * `/logout`: GET
 */
const router: Router = express.Router({ caseSensitive: true });

router.get("/logout", (req: Request, res: Response) => {
  req.on("error", (err: Error) => {
    if (isInDevelopment()) console.log(err);
    res.status(500).end();
  });

  res.on("error", (err: Error) => {
    if (isInDevelopment()) console.log(err);
    res.status(500).end();
  });

  if (req.session.user)
    req.session.destroy((err: any) => {
      if (err) {
        if (isInDevelopment()) console.log(err);
        res.status(500).end();
      }
    });

  res.redirect("/login");
});

export default router;
