// External libs
import path from "path";
import express, { Router, Request, Response } from "express";
import { PoolConnection } from "express-mysql-session/node_modules/mysql2";
import { QueryError, QueryResult, RowDataPacket } from "mysql2";

// Internal libs
import { config, server } from "../utils/Storage";
import { StockFile, User } from "../utils/Structures";
import {
  getUser,
  hashPassword,
  isInDevelopment,
  isInvalid,
  processFiles,
} from "../utils/Functions";

/**
 * User router
 *
 * `/user/:username`: GET
 *
 * `/user/:username/edit`: GET
 *
 * `/profile`: GET, POST
 */
const router: Router = express.Router({ caseSensitive: true });

router.get("/user/:username", (req: Request, res: Response) => {
  const user: User | undefined = req.session.user;
  const username: string | undefined = req.params.username?.toString();

  if (user && username) {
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
                  const resultUser: RowDataPacket | undefined = (
                    result as RowDataPacket[]
                  )[0];

                  if (resultUser) {
                    const userObj: User | undefined = getUser(resultUser);

                    if (userObj) {
                      const userGallery: string = path.resolve(
                        `./${config.config.server.rootDir}/${resultUser.username}/stock`,
                      );
                      const files:
                        { files: StockFile[]; pages: number } | undefined =
                        processFiles(
                          userGallery,
                          resultUser.username,
                          req,
                          res,
                          undefined,
                          undefined,
                          true,
                        );

                      const viewedUser: User = {
                        user_id: resultUser.user_id,
                        username: resultUser.username,
                        email: resultUser.email,
                        display_name: resultUser.display_name,
                        bio: resultUser.bio,
                        avatar_url: resultUser.avatar_url,
                        admin: resultUser.admin,
                        creation_date: resultUser.creation_date,
                        last_active: resultUser.last_active,
                      };

                      const sameUser: boolean =
                        user.user_id === viewedUser.user_id;

                      res.render(
                        "profile",
                        {
                          user: user,
                          viewedUser: sameUser ? null : viewedUser,
                          sameUser: sameUser,
                          files: files ? files.files : null,
                          directoryIcon: `/views/directory.png`,
                          stylesheet: `/views/profile.css`,
                          favicon: `/views/favicon.ico`,
                        },
                        (err4: Error | null | undefined, html: string) => {
                          if (err4) {
                            if (isInDevelopment()) console.log(err4);
                            res.status(500).end();
                            return;
                          }

                          if (html) res.status(200).send(html);
                        },
                      );
                    } else res.status(500).end();
                  } else res.status(404).end();
                } else res.status(404).end();
              },
            );
          }
        },
      );
  } else res.redirect("/login");
});

router.get("/user/:username/edit", (req: Request, res: Response) => {
  const user: User | undefined = req.session.user;
  const username: string | undefined = req.params.username?.toString();

  if (user && username && user.username === username)
    res.render(
      "editprofile",
      {
        user: user,
        script: `/views/editprofile.js`,
        stylesheet: `/views/editprofile.css`,
        favicon: `/views/favicon.ico`,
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
  else res.redirect("/login");
});

router
  .route("/profile")
  .get((req: Request, res: Response) => {
    res.redirect(
      req.session.user ? `/user/${req.session.user.username}` : "/login",
    );
  })
  .post(express.json(), (req: Request, res: Response) => {
    const currentUser: User | undefined = req.session.user;

    if (currentUser)
      if (req.body) {
        const {
          email,
          password,
          confirm_password,
          display_name,
          avatar,
          bio,
        }: {
          email: any;
          password: any;
          confirm_password: any;
          display_name: any;
          avatar: any;
          bio: any;
        } = req.body;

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
                  "SELECT * FROM `users` WHERE `user_id`=?",
                  [currentUser.user_id],
                  (err2: QueryError | null, result: QueryResult) => {
                    if (err2) {
                      if (isInDevelopment()) console.log(err2);
                      res.status(500).end();
                      server.database!.releaseConnection(connection);
                      return;
                    }

                    if (Array.isArray(result)) {
                      const resultUser: RowDataPacket | undefined = (
                        result as RowDataPacket[]
                      )[0];

                      if (resultUser) {
                        const user: User | undefined = getUser(
                          resultUser,
                          true,
                        );

                        if (user) {
                          const values: (string | number | null)[] = [];
                          const queryParts: string[] = [];
                          const changed: {
                            email: boolean;
                            password: boolean | "unmatched";
                            display_name: boolean;
                            bio: boolean;
                            avatar: boolean | "invalid";
                          } = {
                            email: false,
                            password: false,
                            display_name: false,
                            bio: false,
                            avatar: false,
                          };

                          if (!isInvalid(email) && email !== user.email) {
                            changed.email = true;
                            values.push(email);
                            queryParts.push("`email`=?");
                          }

                          const parts: string[] = user.password!.split("/");
                          const hashedPassword: string | undefined = parts[0];
                          const salt: string | undefined = parts[1];

                          if (
                            !isInvalid(password) &&
                            !isInvalid(confirm_password) &&
                            hashedPassword &&
                            salt &&
                            parts.length === 2
                          ) {
                            const newHashedPassword: string = hashPassword(
                              password,
                              salt,
                            );
                            const confirmHashedPassword: string = hashPassword(
                              confirm_password,
                              salt,
                            );

                            if (
                              newHashedPassword !== user.password &&
                              confirmHashedPassword !== user.password
                            )
                              if (newHashedPassword === confirmHashedPassword) {
                                changed.password = true;
                                values.push(newHashedPassword);
                                queryParts.push("`password`=?");
                              } else changed.password = "unmatched";
                          }

                          if (
                            !isInvalid(display_name) &&
                            display_name !== user.display_name
                          ) {
                            changed.display_name = true;
                            values.push(
                              (display_name as string).length > 0
                                ? display_name
                                : null,
                            );
                            queryParts.push("`display_name`=?");
                          }
                          if (!isInvalid(bio) && bio !== user.bio) {
                            changed.bio = true;
                            values.push(
                              (bio as string).length > 0 ? bio : null,
                            );
                            queryParts.push("`bio`=?");
                          }

                          if (!isInvalid(avatar) && avatar !== user.avatar_url)
                            if ((avatar as string).length === 0) {
                              changed.avatar = true;
                              values.push(null);
                              queryParts.push("`avatar_url`=?");
                            } else if (
                              URL.canParse(avatar) &&
                              ["http:", "https:"].includes(
                                URL.parse(avatar)!.protocol,
                              )
                            ) {
                              changed.avatar = true;
                              values.push(avatar);
                              queryParts.push("`avatar_url`=?");
                            } else changed.avatar = "invalid";

                          if (
                            changed.password === "unmatched" ||
                            changed.avatar === "invalid"
                          ) {
                            res
                              .status(400)
                              .json({
                                ...(changed.password === "unmatched"
                                  ? { password: "unmatched" }
                                  : {}),
                                ...(changed.avatar === "invalid"
                                  ? { avatar: "invalid" }
                                  : {}),
                              })
                              .end();
                            return;
                          }

                          if (queryParts.length !== values.length) {
                            server.database!.releaseConnection(connection);
                            res.status(500).end();
                            return;
                          }

                          if (queryParts.length === 0 || values.length === 0) {
                            server.database!.releaseConnection(connection);
                            res.status(400).end();
                            return;
                          }

                          values.push(user.user_id);

                          connection.query(
                            `UPDATE \`users\` SET ${queryParts.join()} WHERE \`user_id\`=?`,
                            values,
                            (
                              err3: QueryError | null,
                              _result2: QueryResult,
                            ) => {
                              if (err3) {
                                if (isInDevelopment()) console.log(err3);
                                res.status(500).end();
                                server.database!.releaseConnection(connection);
                                return;
                              }

                              server.database!.releaseConnection(connection);

                              if (changed.email)
                                req.session.user!.email = email;
                              if (changed.display_name)
                                req.session.user!.display_name =
                                  (display_name as string).length > 0
                                    ? display_name
                                    : null;
                              if (changed.bio)
                                req.session.user!.bio =
                                  (bio as string).length > 0 ? bio : null;
                              if (changed.avatar)
                                req.session.user!.avatar_url =
                                  (avatar as string).length > 0 ? avatar : null;

                              res.status(200).end();
                            },
                          );
                        }
                      } else res.status(404).end();
                    } else res.status(404).end();
                  },
                );
              }
            },
          );
      } else res.status(403).end();
  });

export default router;
