import path from "path";
import fs from "fs";
import express, { Router, Request, Response } from "express";
import { isInDevelopment } from "../utils/Functions";
import { config } from "../utils/Storage";

/**
 * Views router
 *
 * `/views`: GET
 *
 * `/views/:file`: GET
 */
const router: Router = express.Router({ caseSensitive: true });

router.get("/views/:file", (req: Request, res: Response) => {
  try {
    req.on("error", (err: Error) => {
      if (isInDevelopment()) console.log(err);
      res.status(500).end();
    });

    res.on("error", (err: Error) => {
      if (isInDevelopment()) console.log(err);
      res.status(500).end();
    });

    if (typeof req.params.file !== "string") {
      res.status(500).end();
      return;
    }

    const fullPath: string = path.resolve(`./views/${req.params.file}`);
    const filename: string = path.parse(fullPath).base;
    if (fs.existsSync(fullPath) && config.config.viewsFiles.includes(filename))
      res.status(200).sendFile(fullPath, (err: Error | null | undefined) => {
        if (err) {
          if (isInDevelopment()) console.log(err);
          res.status(500).end();
        }
      });
    else res.status(404).end();
  } catch (err: unknown) {
    console.log(err);
    res.status(500).end();
  }
});

export default router;
