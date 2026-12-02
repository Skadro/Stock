// External libs
import fs from "fs";
import path from "path";
import { escape, unescape } from "querystring";
import express, { Router, Request, Response } from "express";
import { PoolConnection } from "express-mysql-session/node_modules/mysql2";
import multer from "multer";
import { IEntryEvent, Unzip } from "zip-lib";
import mime from "mime";
import { QueryError, QueryResult, RowDataPacket } from "mysql2";
import Database, {
  Database as DatabaseType,
  RunResult,
  Statement,
} from "better-sqlite3";

// Internal libs
import { ProbeResult, probeSync } from "node-av";
import { config, mediaRegEx, server } from "../utils/Storage";
import {
  Dimension,
  EncryptedSignature,
  StockFile,
  User,
} from "../utils/Structures";
import {
  checkTimeDifference,
  checkFileExtention,
  decryptSignature,
  generateSignature,
  getURL,
  isInDevelopment,
  isInteger,
  sendForbidden,
  isInvalid,
  processFiles,
  sanitizeFilename,
  safeJoin,
  safeError,
} from "../utils/Functions";

const upload: multer.Multer = multer({
  limits: {
    fileSize: 10000000000,
    files: 500,
  },
  preservePath: true,
  fileFilter: (
    _req: Request,
    file: Express.Multer.File,
    callback: multer.FileFilterCallback,
  ) => {
    const ext: string = path.parse(file.originalname).ext;

    if (checkFileExtention(ext, true)) callback(null, true);
    else callback(new Error("Invalid file type"));
  },
});

const unzip: Unzip = new Unzip({
  overwrite: false,
  symlinkAsFileOnWindows: false,
  onEntry: function (event: IEntryEvent): void {
    const ext: string = path.parse(event.entryName).ext;

    if (!checkFileExtention(ext, false)) event.preventDefault();
  },
});

/**
 * Stock router
 *
 * `/stock`: GET, POST, DELETE
 *
 * `/user/:username/stock`: GET
 *
 * `/user/:username/stock/*path`: GET
 */
const router: Router = express.Router({ caseSensitive: true });

router
  .route("/stock")
  .get((req: Request, res: Response) => {
    res.redirect(
      req.session.user ? `/user/${req.session.user.username}/stock` : "/login",
    );
  })
  .post(upload.array("media", 500), async (req: Request, res: Response) => {
    const user: User | undefined = req.session.user;

    if (user)
      if (req.files && Array.isArray(req.files) && req.files.length > 0) {
        const userGallery: string = path.resolve(
          `./${config.config.server.rootDir}/${user.username}/stock`,
        );
        if (!fs.existsSync(userGallery))
          fs.mkdirSync(userGallery, { recursive: true });

        for (const file of req.files) {
          const safeName: string | null = sanitizeFilename(file.originalname);
          if (!safeName) continue;

          const nameExt: path.ParsedPath = path.parse(safeName);
          const ext: string = nameExt.ext.trim().toLowerCase();

          const filePath: string | null = safeJoin(userGallery, safeName);
          if (!filePath || fs.existsSync(filePath)) continue;

          fs.writeFileSync(filePath, file.buffer);

          if (ext === ".zip") {
            const targetPath: string | null = safeJoin(
              userGallery,
              nameExt.name.trim(),
            );
            if (!targetPath) {
              fs.rmSync(filePath);
              continue;
            }

            await unzip
              .extract(filePath, targetPath)
              .then(() => {
                fs.rmSync(filePath);
              })
              .catch((err: any) => {
                if (isInDevelopment()) console.log(err);
                fs.rmSync(filePath);
                res.status(500).end();
              });
          }
        }

        if (res.statusCode !== 500) res.status(201).end();
      } else res.status(400).end();
    else res.status(401).end();
  })
  .delete(express.text(), (req: Request, res: Response) => {
    const user: User | undefined = req.session.user;

    if (user)
      if (!isInvalid(req.body) && typeof req.body === "string") {
        const urlPath: string = new URL(req.body).pathname;
        const filePath: string = urlPath.split("/").slice(4).join("/");

        if (filePath.length > 0) {
          const fullPath: string = path.resolve(
            `./${config.config.server.rootDir}/${user.username}/stock/${filePath}`,
          );

          if (fs.existsSync(fullPath)) {
            const pathStats: fs.Stats = fs.lstatSync(fullPath);

            if (pathStats.isFile() || pathStats.isDirectory())
              fs.rmSync(fullPath, { force: true });
          }

          res.status(200).end();
        }
      } else res.status(400).end();
    else res.status(403).end();
  });

router.get("/user/:username/stock", (req: Request, res: Response) => {
  const user: User | undefined = req.session.user;
  const username: string | undefined = req.params.username?.toString();

  if (user && username) {
    const userStock: string = path.resolve(
      `./${config.config.server.rootDir}/${username}/stock`,
    );

    if (fs.existsSync(userStock))
      if (server.database)
        server.database.getConnection(
          (err: NodeJS.ErrnoException | null, connection: PoolConnection) => {
            if (server.database) {
              if (err) {
                if (isInDevelopment()) console.log(err);
                res.status(500).end();
                server.database.releaseConnection(connection);
                return;
              }

              connection.query(
                "SELECT * FROM `users` WHERE `username`=?",
                [username],
                (err2: QueryError | null, result: QueryResult) => {
                  if (err2) {
                    if (isInDevelopment()) console.log(err2);
                    res.status(500).end();
                    server.database!.releaseConnection(connection);
                    return;
                  }

                  server.database!.releaseConnection(connection);

                  if (Array.isArray(result)) {
                    const userObj: RowDataPacket | undefined = (
                      result as RowDataPacket[]
                    )[0];

                    if (userObj) {
                      const url: string = getURL("user", username, "stock");
                      const files:
                        { files: StockFile[]; pages: number } | undefined =
                        processFiles(userStock, username, req, res, url);
                      if (!files) return;

                      const sameUser: boolean = user.username === username;

                      res.render(
                        "stock",
                        {
                          meta: {
                            pageTitle: `${sameUser ? "My" : `${username}'s`} stock`,
                            title: `${username}'s stock`,
                            description: `${username}'s stock`,
                            siteName: "Stock",
                            url: url,
                            image:
                              user.avatar_url ?? getURL("views", "stock.jpg"),
                            oEmbed: `${getURL()}/oembed?url=${escape(url)}`,
                          },
                          stylesheet: `/views/stock.css`,
                          favicon: `/views/favicon.ico`,
                          directoryIcon: `/views/directory.png`,
                          files: files.files,
                          numPages: files.pages,
                          page: req.query.page
                            ? parseInt(req.query.page.toString())
                            : 1,
                          secured: process.env.TLS_CERT && process.env.TLS_KEY,
                        },
                        (err5: Error | null | undefined, html: string) => {
                          if (err5) {
                            if (isInDevelopment()) console.log(err5);
                            res.status(500).end();
                            return;
                          }

                          if (html) res.status(200).send(html);
                        },
                      );
                    } else res.status(404).end();
                  } else res.status(404).end();
                },
              );
            } else res.status(500).end();
          },
        );
      else res.status(500).end();
    else res.status(404).end();
  } else res.redirect("/login");
});

router.get("/user/:username/stock/*path", (req: Request, res: Response) => {
  const user: User | undefined = req.session.user;
  const username: string | undefined = req.params.username?.toString();

  if (username && Array.isArray(req.params.path)) {
    const userDir: string = path.resolve(
      `./${config.config.server.rootDir}/${username}`,
    );
    const dirPath: string = req.params.path.join("/");

    const fullPath: string | null = safeJoin(`${userDir}/stock`, dirPath);

    if (!fullPath || !fs.existsSync(fullPath)) {
      if (req.query.source && req.query.source.toString() === "1") {
        sendForbidden(res);
        return;
      }
      res.status(404).end();
      return;
    }

    const stats: fs.Stats = fs.lstatSync(fullPath);
    const type: string | null = stats.isDirectory()
      ? "directory"
      : mime.getType(path.parse(fullPath).ext);
    const mediaType: "directory" | "image" | "video" | null =
      stats.isDirectory()
        ? "directory"
        : mediaRegEx.image.test(path.parse(fullPath).ext)
          ? "image"
          : mediaRegEx.video.test(path.parse(fullPath).ext)
            ? "video"
            : null;

    if (type === "directory" && mediaType === "directory") {
      if (!user) {
        res.redirect("/login");
        return;
      }

      const url: string = getURL("user", username, "stock", dirPath);
      const files: { files: StockFile[]; pages: number } | undefined =
        processFiles(fullPath, username, req, res, url, dirPath);
      if (!files) return;

      const sameUser: boolean = user.username === username;

      res.render(
        "stock",
        {
          meta: {
            pageTitle: `${sameUser ? "My" : `${username}'s`} stock`,
            title: `${username}'s stock - ${dirPath}`,
            description: `${username}'s stock - ${dirPath}`,
            siteName: "Stock",
            author: username,
            url: url,
            image: user.avatar_url ?? getURL("views", "stock.jpg"),
            oEmbed: `${getURL()}/oembed?url=${escape(url)}`,
          },
          stylesheet: `/views/stock.css`,
          favicon: `/views/favicon.ico`,
          directoryIcon: `/views/directory.png`,
          files: files.files,
          numPages: files.pages,
          page: req.query.page ? parseInt(req.query.page.toString()) : 1,
          secured: process.env.TLS_CERT && process.env.TLS_KEY,
        },
        (err: Error | null | undefined, html: string) => {
          if (err) {
            if (isInDevelopment()) console.log(err);
            res.status(500).end();
            return;
          }

          if (html) res.status(200).send(html);
        },
      );
    } else if (type && mediaType) {
      const filenameParts: string[] = dirPath.split("/");
      const filename: string | undefined =
        filenameParts[filenameParts.length - 1];
      if (!filename) {
        res.status(404).end();
        return;
      }

      const dimensions: DatabaseType = new Database(`${userDir}/dimensions.db`);

      dimensions.pragma("journal_mode = WAL");
      dimensions.exec(
        `CREATE TABLE IF NOT EXISTS dimensions (filepath TEXT PRIMARY KEY, width INTEGER NOT NULL, height INTEGER NOT NULL, duration INTEGER NULL)`,
      );

      const selectDnStmt: Statement<string, Dimension> = dimensions.prepare<
        string,
        Dimension
      >(
        "SELECT filepath, width, height, duration FROM dimensions WHERE filepath = ?",
      );

      let fileDimensions: Dimension | undefined = selectDnStmt.get(fullPath);

      if (!fileDimensions) {
        const insertDnStmt: Statement<
          [string, number, number, number | null],
          RunResult
        > = dimensions.prepare<
          [string, number, number, number | null],
          RunResult
        >(
          `INSERT INTO dimensions (filepath, width, height, duration) VALUES (?, ?, ?, ?)`,
        );

        const data: ProbeResult = probeSync(fullPath);

        if (
          data.streams[0] &&
          data.streams[0].width &&
          data.streams[0].height
        ) {
          insertDnStmt.run(
            fullPath,
            data.streams[0].width,
            data.streams[0].height,
            data.duration > 0 ? Math.floor(data.duration) : null,
          );

          fileDimensions = {
            filepath: fullPath,
            width: data.streams[0].width,
            height: data.streams[0].height,
          };
        }
      }

      if (fileDimensions)
        if (req.query.source && req.query.source.toString() === "1")
          if (req.query.signature && req.query.iv) {
            const decryptedSignature: string | null = decryptSignature(
              unescape(req.query.signature.toString()),
              Buffer.from(process.env.MEDIA_KEY!, "hex"),
              unescape(req.query.iv.toString()),
            );
            if (!decryptedSignature) {
              sendForbidden(res);
              return;
            }

            const signatureParts: string[] = decryptedSignature.split("|");
            if (signatureParts.length !== 2) {
              sendForbidden(res);
              return;
            }
            if (!signatureParts[0] || !signatureParts[1]) {
              sendForbidden(res);
              return;
            }

            if (
              isInteger(signatureParts[0]) &&
              checkTimeDifference(
                signatureParts[0],
                config.config.server.signatureExpiry,
              ) &&
              signatureParts[1] === path.parse(fullPath).base
            ) {
              res.set("Content-Type", type);
              res
                .status(200)
                .sendFile(
                  fullPath,
                  (err2: NodeJS.ErrnoException | null | undefined) => {
                    if (err2) {
                      if (
                        isInDevelopment() &&
                        err2.code !== "ECONNABORTED" &&
                        err2.code !== "ECONNRESET" &&
                        err2.code !== "EPIPE"
                      )
                        console.log(err2);
                      safeError(res, 500);
                    }
                  },
                );
            } else sendForbidden(res);
          } else sendForbidden(res);
        else if (req.query.thumbnail && req.query.thumbnail.toString() === "1")
          if (req.query.signature && req.query.iv) {
            const decryptedSignature: string | null = decryptSignature(
              unescape(req.query.signature.toString()),
              Buffer.from(process.env.MEDIA_KEY!, "hex"),
              unescape(req.query.iv.toString()),
            );
            if (!decryptedSignature) {
              sendForbidden(res);
              return;
            }

            const signatureParts: string[] = decryptedSignature.split("|");
            if (signatureParts.length !== 2) {
              sendForbidden(res);
              return;
            }
            if (!signatureParts[0] || !signatureParts[1]) {
              sendForbidden(res);
              return;
            }

            if (
              isInteger(signatureParts[0]) &&
              checkTimeDifference(
                signatureParts[0],
                config.config.server.signatureExpiry,
              ) &&
              signatureParts[1] === path.parse(fullPath).base
            ) {
            }
          } else sendForbidden(res);
        else {
          const url: string = getURL("user", username, "stock", dirPath);

          if (req.query.signature || req.query.iv) {
            res.redirect(url);
            return;
          }

          const signature: EncryptedSignature | null = generateSignature(
            `${Date.now()}|${path.parse(fullPath).base}`,
            Buffer.from(process.env.MEDIA_KEY!, "hex"),
          );
          if (!signature) {
            res.status(500).end();
            return;
          }

          res.render(
            "media",
            {
              meta: {
                title: filename,
                description: `${filename} (${fileDimensions.width}x${fileDimensions.height})`,
                filename: filename,
                mediaType: mediaType,
                contentType: type,
                width: fileDimensions.width,
                height: fileDimensions.height,
                url: url,
                stockURL: getURL("user", username, "stock"),
                siteName: "Stock",
                mediaURL: `${url}?source=1&signature=${escape(signature.signature)}&iv=${escape(signature.iv)}`,
                thumbnail: `${getURL(username, "stock", dirPath)}?thumbnail=1&signature=${escape(signature.signature)}&iv=${escape(signature.iv)}`,
                oEmbed: `${getURL()}/oembed?url=${escape(url)}`,
              },
              stylesheet: "/views/media.css",
              favicon: "/views/favicon.ico",
              script: "/views/media.js",
              secured: process.env.TLS_CERT && process.env.TLS_KEY,
              sameUser: user && user.username === username,
            },
            (err2: Error | null | undefined, html: string) => {
              if (err2) {
                if (isInDevelopment()) console.log(err2);
                res.status(500).end();
                return;
              }

              if (html) res.status(200).send(html);

              dimensions.close();
            },
          );
        }
      else res.status(404).end();
    } else res.status(404).end();
  } else res.redirect("/login");
});

export default router;
