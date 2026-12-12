import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function prepareBackupStaging(directory) {
  // The host gives the service exclusive ownership of the installation.
  // Temporary copies surviving a forced stop can be removed on reopen.
  const base = join(directory, "backup-staging");
  await rm(base, { recursive: true, force: true });
  await mkdir(base, { mode: 0o700 });
  let active = false;
  let checkpoint;

  return {
    progress(key) {
      return checkpoint?.key === key ? checkpoint.point : undefined;
    },
    async stage(resume) {
      if (active || (resume?.segments && (checkpoint?.key !== resume.key ||
          checkpoint.point.segments !== resume.segments))) return undefined;

      active = true;
      try {
        let directory;
        if (resume?.segments) {
          directory = checkpoint.directory;
          checkpoint = undefined;
        } else {
          if (resume && checkpoint?.key === resume.key) {
            await rm(checkpoint.directory, { force: true, recursive: true });
            checkpoint = undefined;
          }
          directory = await mkdtemp(join(base, "copy-"));
        }

        const path = (index) => {
          if (!Number.isSafeInteger(index) || index < 0)
            throw new RangeError("El índice de la copia no es válido.");
          return join(directory, String(index));
        };
        let cleanup;
        return {
          async write(index, bytes) {
            const destination = path(index);
            const temporary = destination + ".part";
            try {
              await writeFile(temporary, bytes, { mode: 0o600, flag: "wx" });
              await rename(temporary, destination);
            } catch (error) {
              await rm(temporary, { force: true });
              throw error;
            }
          },
          read: (index) => readFile(path(index)),
          close: (point) => cleanup ??= (async () => {
            try {
              if (point && resume) {
                if (checkpoint)
                  await rm(checkpoint.directory, { force: true, recursive: true });
                checkpoint = { key: resume.key, directory, point };
              } else {
                await rm(directory, { recursive: true, force: true });
              }
            } finally {
              active = false;
            }
          })(),
        };
      } catch (error) {
        active = false;
        throw error;
      }
    },
  };
}
