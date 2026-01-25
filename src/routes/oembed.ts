// External libs
import path from "path";
import fs from "fs";
import { escape, unescape } from "querystring";
import ffmpeg from "fluent-ffmpeg";
import express, { Router, Request, Response } from "express";
import mime from "mime";

// Internal libs
import { config, mediaRegEx } from "../utils/Storage";
import { generateSignature, getURL, isInDevelopment } from "../utils/Functions";
import { EncryptedSignature } from "../utils/Structures";

/**
 * oEmbed router
 *
 * `/oembed`: GET
 */
const router: Router = express.Router({ caseSensitive: true });

router.get(`/oembed`, (req: Request, res: Response) => {
  req.on("error", (err: Error) => {
    if (isInDevelopment()) console.log(err);
    res.status(500).end();
  });

  res.on("error", (err: Error) => {
    if (isInDevelopment()) console.log(err);
    res.status(500).end();
  });

  if (req.query.url && req.query.format) {
    const pathParts: string[] = unescape(req.query.url.toString()).split("/");
    console.log(pathParts);
    pathParts.splice(0, 3);

    const fullPath: string = path.resolve(`./${config.config.server.rootDir}/${pathParts.slice(1).join("/")}`);
    console.log(pathParts);

    console.log(fullPath);

    if (!fs.existsSync(fullPath)) {
      res.status(404).end();
      console.log('kk')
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

    const filePath: string[] = pathParts.slice(4);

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
          provider_name: 'Stock',
          provider_url: getURL(),
        };

        res.set("Content-Type", "application/json");
        res.status(200).send(oEmbedObject);
      } else if (req.query.format && req.query.format.toString() === "xml") {
        const oEmbedXML: string = `<?xml version="1.0" encoding="utf-8" standalone="yes"?>
                            <oembed>
                                <version>1.0</version>
                                <type>link</type>
                                <title>${escape(path.parse(fullPath).base)}</title>
                                <provider_name>Stock</provider_name>
                                <provider_url>${escape(getURL())}</provider_url>
                            </oembed>`;

        res.set("Content-Type", "text/xml");
        res.status(200).send(oEmbedXML);
      } else res.status(404).end();

      return;
    }

    if (mediaType === "image")
      ffmpeg(fullPath).ffprobe((err: any, data: ffmpeg.FfprobeData) => {
        if (err) {
          if (isInDevelopment()) console.log(err);
          res.status(500).end();
          return;
        }

        if (data.streams[0] && type)
          if (data.streams[0].width && data.streams[0].height) {
            const signature: EncryptedSignature | null = generateSignature(
              `${Date.now()}|${path.parse(fullPath).base}`,
              Buffer.from(process.env.KEY!, "hex"),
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
                width: data.streams[0].width,
                height: data.streams[0].height,
                title: path.parse(fullPath).base,
                html: `<iframe src="${getURL(pathParts[0], pathParts[1], pathParts[2], pathParts[3], filePath.length > 0 ? filePath.join("/") : undefined)}?source=1&signature=${signature.signature}&iv=${signature.iv}" type="${type}" width="${data.streams[0].width}" height="${data.streams[0].height}" title="${filePath[filePath.length - 1]}"</iframe>`,
                url: `${getURL(pathParts[0], pathParts[1], pathParts[2], pathParts[3], filePath.length > 0 ? filePath.join("/") : undefined)}?source=1&signature=${signature.signature}&iv=${signature.iv}`,
                provider_name: 'Stock',
                provider_url: getURL(),
              };

              res.set("Content-Type", "application/json");
              res.status(200).send(oEmbedObject);
            } else if (
              req.query.format &&
              req.query.format.toString() === "xml"
            ) {
              const oEmbedXML: string = `<?xml version="1.0" encoding="utf-8" standalone="yes"?>
                                        <oembed>
                                            <version>1.0</version>
                                            <type>photo</type>
                                            <width>${data.streams[0].width}</width>
                                            <height>${data.streams[0].height}</height>
                                            <title>${escape(path.parse(fullPath).base)}</title>
                                            <html>${escape(`<iframe src="${getURL(pathParts[0], pathParts[1], pathParts[2], pathParts[3], filePath.length > 0 ? filePath.join("/") : undefined)}?source=1&signature=${signature.signature}&iv=${signature.iv}" type="${type}" width="${data.streams[0].width}" height="${data.streams[0].height}" title="${filePath[filePath.length - 1]}"</iframe>`)}</html>
                                            <url>${escape(`${getURL(pathParts[0], pathParts[1], pathParts[2], pathParts[3], filePath.length > 0 ? filePath.join("/") : undefined)}?source=1&signature=${signature.signature}&iv=${signature.iv}`)}</url>
                                            <provider_name>Stock</provider_name>
                                            <provider_url>${escape(getURL())}</provider_url>
                                        </oembed>`;

              res.set("Content-Type", "text/xml");
              res.status(200).send(oEmbedXML);
            } else res.status(404).end();
          } else res.status(404).end();
        else res.status(404).end();
      });
    else if (mediaType === "video")
      ffmpeg(fullPath).ffprobe((err: any, data: ffmpeg.FfprobeData) => {
        if (err) {
          if (isInDevelopment()) console.log(err);
          res.status(500).end();
          return;
        }

        if (data.streams[0] && type)
          if (
            data.streams[0].width &&
            data.streams[0].height &&
            data.streams[0].duration
          ) {
            const signature: EncryptedSignature | null = generateSignature(
              `${Date.now()}|${path.parse(fullPath).base}`,
              Buffer.from(process.env.KEY!, "hex"),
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
                width: data.streams[0].width,
                height: data.streams[0].height,
                duration: Math.floor(Number(data.streams[0].duration)),
                url: getURL(
                  pathParts[0],
                  pathParts[1],
                  pathParts[2],
                  pathParts[3],
                  filePath.length > 0 ? filePath.join("/") : undefined,
                ),
                title: path.parse(fullPath).base,
                thumbnail_url: `${getURL(pathParts[0], pathParts[1], pathParts[2], pathParts[3], filePath.length > 0 ? filePath.join("/") : undefined)}_thumb.png?signature=${signature.signature}&iv=${signature.iv}`,
                thumbnail_width: data.streams[0].width,
                thumbnail_height: data.streams[0].height,
                html: `<iframe src="${getURL(pathParts[0], pathParts[1], pathParts[2], pathParts[3], filePath.length > 0 ? filePath.join("/") : undefined)}?source=1&signature=${signature.signature}&iv=${signature.iv}" type="${type}" width="${data.streams[0].width}" height="${data.streams[0].height}" allowfullscreen</iframe>`,
                provider_name: 'Stock',
                provider_url: getURL(),
              };

              res.set("Content-Type", "application/json");
              res.status(200).send(oEmbedObject);
            } else if (
              req.query.format &&
              req.query.format.toString() === "xml"
            ) {
              const oEmbedXML: string = `<?xml version="1.0" encoding="utf-8" standalone="yes"?>
                                        <oembed>
                                            <version>1.0</version>
                                            <type>video</type>
                                            <width>${data.streams[0].width}</width>
                                            <height>${data.streams[0].height}</height>
                                            <duration>${Math.floor(Number(data.streams[0].duration))}</duration>
                                            <url>${escape(getURL(pathParts[0], pathParts[1], pathParts[2], pathParts[3], filePath.length > 0 ? filePath.join("/") : undefined))}</url>
                                            <title>${escape(path.parse(fullPath).base)}</title>
                                            <thumbnail_url>${escape(`${getURL(pathParts[0], pathParts[1], pathParts[2], pathParts[3], filePath.length > 0 ? filePath.join("/") : undefined)}_thumb.png?signature=${signature.signature}&iv=${signature.iv}`)}</thumbnail_url>
                                            <thumbnail_width>${data.streams[0].width}</thumbnail_width>
                                            <thumbnail_height>${data.streams[0].height}</thumbnail_height>
                                            <html>${escape(`<iframe src="${getURL(pathParts[0], pathParts[1], pathParts[2], pathParts[3], filePath.length > 0 ? filePath.join("/") : undefined)}?source=1&signature=${signature.signature}&iv=${signature.iv}" type="${type}" width="${data.streams[0].width}" height="${data.streams[0].height}" allowfullscreen</iframe>`)}</html>
                                            <provider_name>Stock</provider_name>
                                            <provider_url>${escape(getURL())}</provider_url>
                                        </oembed>`;

              res.set("Content-Type", "text/xml");
              res.status(200).send(oEmbedXML);
            } else res.status(404).end();
          } else res.status(404).end();
        else res.status(404).end();
      });
    else res.status(404).end();
  } else res.status(404).end();
});

export default router;
