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
  if (req.session.user)
    req.session.destroy((err: any) => {
      if (err) {
        if (isInDevelopment()) console.log(err);
        res.status(500).end();
      }

      res.redirect("/login");
    });
  else res.status(403).end();
});

export default router;
