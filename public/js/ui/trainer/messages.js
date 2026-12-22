import { BACKUP_PROFILES_MAX, BackupError } from "../../game/profileBackup.js";
import { ProfileError } from "../../game/profileBook.js";
const PROFILE_ERRORS = {
    name_empty: "Upiši ime profila.",
    name_taken: "Profil sa tim imenom već postoji. Izaberi drugo ime.",
    unknown: "Taj profil više ne postoji. Zatvori i ponovo otvori Trainer.",
    active: "Aktivan profil ne može da se obriše. Prvo otvori drugi profil.",
    last: "Poslednji profil ne može da se obriše.",
    storage: "Nema dovoljno prostora za čuvanje. Ništa nije promenjeno. Obriši profil koji više nije potreban, pa pokušaj ponovo.",
};
const BACKUP_ERRORS = {
    unreadable: () => "Fajl nije čitljiv ili je oštećen. Ništa nije promenjeno.",
    foreign: () => "Ovo nije backup igre Millionaire City. Ništa nije promenjeno.",
    newer: () => "Backup je napravljen u novijoj verziji igre. Ništa nije promenjeno.",
    empty: () => "U fajlu nema nijednog profila.",
    too_many: () => `Fajl ima više od ${BACKUP_PROFILES_MAX} profila, što je najveći dozvoljen broj.`,
    damaged_city: (name) => `Grad profila „${name}“ je oštećen, pa fajl nije uvezen. Ništa nije promenjeno.`,
};
// Null for an error the Trainer does not know.
export function errorText(error) {
    if (error instanceof ProfileError)
        return PROFILE_ERRORS[error.reason];
    if (error instanceof BackupError)
        return BACKUP_ERRORS[error.reason](error.profileName);
    return null;
}
//# sourceMappingURL=messages.js.map