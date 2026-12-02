// External libs
import path from "path";
import fs from "fs";
import { unescape } from "querystring";
import express, { Router, Request, Response } from "express";
import mime from "mime";
import Database, { Database as DatabaseType, Statement } from "better-sqlite3";

// Internal libs
import { config, mediaRegEx } from "../utils/Storage";
import {
  escapeHtmlAttribute,
  generateSignature,
  getURL,
} from "../utils/Functions";
import { Dimension, EncryptedSignature } from "../utils/Structures";

/**
 * oEmbed router
 *
 * `/oembed`: GET
 */
const router: Router = express.Router({ caseSensitive: true });

router.get(`/oembed`, (req: Request, res: Response) => {
  if (req.query.url && req.query.format) {
    const pathParts: string[] = unescape(req.query.url.toString()).split("/");
    pathParts.splice(0, 3);
    const filePath: string = pathParts.slice(1).join("/");

    const fullPath: string = path.resolve(
      `./${config.config.server.rootDir}/${filePath}`,
    );

    if (!fs.existsSync(fullPath)) {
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
      if (req.query.format && req.query.format.toString() === "json") {
        const oEmbedObject: {
          version: string;
          type: string;
          title: string;
          provider_name: string;
          provider_url: string;
        } = {
          version: "1.0",
          type: "link",
          title: path.parse(fullPath).base,
          provider_name: "Stock",
          provider_url: getURL(),
        };

        res.set("Content-Type", "application/json");
        res.status(200).send(oEmbedObject);
      } else if (req.query.format && req.query.format.toString() === "xml") {
        const oEmbedXML: string = `<?xml version="1.0" encoding="utf-8" standalone="yes"?>
                            <oembed>
                                <version>1.0</version>
                                <type>link</type>
                                <title>${escapeHtmlAttribute(path.parse(fullPath).base)}</title>
                                <provider_name>Stock</provider_name>
                                <provider_url>${escapeHtmlAttribute(getURL())}</provider_url>
                            </oembed>`;

        res.set("Content-Type", "text/xml");
        res.status(200).send(oEmbedXML);
      } else res.status(404).end();

      return;
    }

    const dimensions: DatabaseType = new Database(
      `./${config.config.server.rootDir}/${pathParts[1]}/dimensions.db`,
    );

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

    const fileDimensions: Dimension | undefined = selectDnStmt.get(fullPath);

    const mediaURL: string = getURL(pathParts[0], filePath);

    if (mediaType === "image")
      if (fileDimensions && type) {
        const signature: EncryptedSignature | null = generateSignature(
          `${Date.now()}|${path.parse(fullPath).base}`,
          Buffer.from(process.env.MEDIA_KEY!, "hex"),
        );
        if (!signature) {
          res.status(404).end();
          return;
        }

        if (req.query.format && req.query.format.toString() === "json") {
          const oEmbedObject: {
            version: string;
            type: string;
            width: number;
            height: number;
            title: string;
            html: string;
            url: string;
            provider_name: string;
            provider_url: string;
          } = {
            version: "1.0",
            type: "photo",
            width: fileDimensions.width,
            height: fileDimensions.height,
            title: path.parse(fullPath).base,
            html: `<iframe src="${mediaURL}?source=1&signature=${signature.signature}&iv=${signature.iv}" type="${type}" width="${fileDimensions.width}" height="${fileDimensions.height}" title="${escapeHtmlAttribute(filePath[filePath.length - 1]!)}"></iframe>`,
            url: `${mediaURL}?source=1&signature=${signature.signature}&iv=${signature.iv}`,
            provider_name: "Stock",
            provider_url: getURL(),
          };

          res.set("Content-Type", "application/json");
          res.status(200).send(oEmbedObject);
        } else if (req.query.format && req.query.format.toString() === "xml") {
          const oEmbedXML: string = `<?xml version="1.0" encoding="utf-8" standalone="yes"?>
                                        <oembed>
                                            <version>1.0</version>
                                            <type>photo</type>
                                            <width>${fileDimensions.width}</width>
                                            <height>${fileDimensions.height}</height>
                                            <title>${escapeHtmlAttribute(path.parse(fullPath).base)}</title>
                                            <html><![CDATA[<iframe src="${mediaURL}?source=1&signature=${signature.signature}&iv=${signature.iv}" type="${type}" width="${fileDimensions.width}" height="${fileDimensions.height}" title="${filePath[filePath.length - 1]}"></iframe>]]></html>
                                            <url>${escapeHtmlAttribute(`${mediaURL}?source=1&signature=${signature.signature}&iv=${signature.iv}`)}</url>
                                            <provider_name>Stock</provider_name>
                                            <provider_url>${escapeHtmlAttribute(getURL())}</provider_url>
                                        </oembed>`;

          res.set("Content-Type", "text/xml");
          res.status(200).send(oEmbedXML);
        } else res.status(404).end();
      } else res.status(404).end();
    else if (mediaType === "video")
      if (
        fileDimensions &&
        fileDimensions.width &&
        fileDimensions.height &&
        fileDimensions.duration
      ) {
        const signature: EncryptedSignature | null = generateSignature(
          `${Date.now()}|${path.parse(fullPath).base}`,
          Buffer.from(process.env.MEDIA_KEY!, "hex"),
        );
        if (!signature) {
          res.status(404).end();
          return;
        }

        if (req.query.format && req.query.format.toString() === "json") {
          const oEmbedObject: {
            version: string;
            type: string;
            width: number;
            height: number;
            duration: number;
            url: string;
            title: string;
            thumbnail_url: string;
            thumbnail_width: number;
            thumbnail_height: number;
            html: string;
            provider_name: string;
            provider_url: string;
          } = {
            version: "1.0",
            type: "video",
            width: fileDimensions.width,
            height: fileDimensions.height,
            duration: fileDimensions.duration,
            url: mediaURL,
            title: path.parse(fullPath).base,
            thumbnail_url: `${mediaURL}?thumbnail=1&signature=${signature.signature}&iv=${signature.iv}`,
            thumbnail_width: fileDimensions.width,
            thumbnail_height: fileDimensions.height,
            html: `<iframe src="${mediaURL}?source=1&signature=${signature.signature}&iv=${signature.iv}" type="${type}" width="${fileDimensions.width}" height="${fileDimensions.height}" allowfullscreen></iframe>`,
            provider_name: "Stock",
            provider_url: getURL(),
          };

          res.set("Content-Type", "application/json");
          res.status(200).send(oEmbedObject);
        } else if (req.query.format && req.query.format.toString() === "xml") {
          const oEmbedXML: string = `<?xml version="1.0" encoding="utf-8" standalone="yes"?>
                                        <oembed>
                                            <version>1.0</version>
                                            <type>video</type>
                                            <width>${fileDimensions.width}</width>
                                            <height>${fileDimensions.height}</height>
                                            <duration>${fileDimensions.duration}</duration>
                                            <url>${escapeHtmlAttribute(mediaURL)}</url>
                                            <title>${escapeHtmlAttribute(path.parse(fullPath).base)}</title>
                                            <thumbnail_url>${escapeHtmlAttribute(`${mediaURL}?thumbnail=1&signature=${signature.signature}&iv=${signature.iv}`)}</thumbnail_url>
                                            <thumbnail_width>${fileDimensions.width}</thumbnail_width>
                                            <thumbnail_height>${fileDimensions.height}</thumbnail_height>
                                            <html><![CDATA[<iframe src="${mediaURL}?source=1&signature=${signature.signature}&iv=${signature.iv}" type="${type}" width="${fileDimensions.width}" height="${fileDimensions.height}" allowfullscreen></iframe>]]></html>
                                            <provider_name>Stock</provider_name>
                                            <provider_url>${escapeHtmlAttribute(getURL())}</provider_url>
                                        </oembed>`;

          res.set("Content-Type", "text/xml");
          res.status(200).send(oEmbedXML);
        } else res.status(404).end();
      } else res.status(404).end();
    else res.status(404).end();
  } else res.status(404).end();
});

export default router;
