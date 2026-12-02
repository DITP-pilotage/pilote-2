import { randomUUID } from "node:crypto";
import { BadRequestError } from "@/shared/errors/bad-request-error";
import { SanitizerHTML } from "@/server/app/domain/SanitizerHTML";

export class Nouveaute {
  private _id: string;

  private _contenu: string;

  private _dateCreation: Date;

  private _version: string;

  private _date: string;

  private _versionAlbert: string | null;

  private constructor(
    id: string,
    contenu: string,
    dateCreation: Date,
    version: string,
    date: string,
    versionAlbert: string | null,
  ) {
    this._id = id;
    this._contenu = contenu;
    this._dateCreation = dateCreation;
    this._version = version;
    this._date = date;
    this._versionAlbert = versionAlbert;
  }

  get id(): string {
    return this._id;
  }

  get contenu(): string {
    return this._contenu;
  }

  get dateCreation(): Date {
    return this._dateCreation;
  }

  get version(): string {
    return this._version;
  }

  get date(): string {
    return this._date;
  }

  get versionAlbert(): string | null {
    return this._versionAlbert;
  }

  static creerNouveaute({
    id,
    contenu,
    dateCreation,
    version,
    date,
    versionAlbert,
  }: {
    id?: string;
    contenu: string;
    dateCreation?: Date;
    version: string;
    date: string;
    versionAlbert?: string | null;
  }): Nouveaute {
    return new Nouveaute(
      id ?? randomUUID(),
      contenu,
      dateCreation ?? new Date(),
      version,
      date,
      versionAlbert ?? null,
    );
  }

  static verifyVersion(version: string): string {
    if (!/^\d+\.\d+\.\d+$/.test(version)) {
      throw new BadRequestError("La version doit être un nombre entier");
    }
    return version;
  }

  static verifyVersionAlbert(versionAlbert: string | null): string | null {
    if (versionAlbert === null) return null;
    if (!/^\d+\.\d+\.\d+$/.test(versionAlbert)) {
      throw new BadRequestError(
        "La version Albert doit être au format X.Y.Z (par exemple 0.4.0)",
      );
    }
    return versionAlbert;
  }

  static sanitizeHtml(html: string): string {
    return SanitizerHTML.sanitize(html);
  }
}
