export type Locale = "en" | "fr";

export const LOCALES: Locale[] = ["en", "fr"];

export const LOCALE_STORAGE_KEY = "planner-locale";

export const EN_MESSAGES = {
  "doc.title": "Collab Whiteboard",

  "home.title": "Collab whiteboard",
  "home.subtitle": "Open a board, share the URL — no login.",
  "home.newBoard": "New board",

  "name.title": "Your name",
  "name.subtitle": "Shown to collaborators near live cursors.",
  "name.placeholder": "e.g. Alex",
  "name.continue": "Continue",
  "name.anonymous": "Anonymous",

  "lang.label": "Language",
  "lang.en": "English",
  "lang.fr": "Français",

  "board.live": "Live",
  "board.connecting": "Connecting…",
  "board.idLine": "board {id}",
  "board.revLine": "rev {rev}",

  "view.zoomToFit": "Zoom to fit",
  "view.zoomToFitTitle": "Zoom and pan so all board items are visible",
  "view.birdEyeAria": "Board overview — click to center the view",
  "view.birdEyeTitle": "Overview: click to pan the view to that area",

  "dock.tools": "Tools",
  "dock.history": "History",
  "dock.appearance": "Appearance",
  "dock.layer": "Layer",
  "dock.boardToolsAria": "Board tools",
  "dock.attrsAria": "Appearance and layer",
  "dock.subpanelFont": "Font",
  "dock.subpanelFontTitle": "Font family and size",
  "dock.subpanelPlacement": "Placement",
  "dock.subpanelPlacementTitle": "Text alignment in the box",
  "dock.subpanelLayer": "Layers",
  "dock.subpanelLayerTitle": "Stacking order, align and distribute",
  "backup.section": "Board",
  "backup.openPicker": "Past backups…",
  "backup.openPickerTitle": "Open a saved backup (read-only)",
  "backup.modalTitle": "Past backups",
  "backup.close": "Close",
  "backup.empty":
    "No backups yet. The server saves a snapshot every 100 edits (revisions 100, 200, …).",
  "backup.openRev": "Revision {rev}",
  "backup.listLoading": "Loading backups…",
  "backup.listFailed": "Could not load the backup list.",
  "backup.loading": "Loading backup…",
  "backup.loadFailed": "Could not load this backup.",
  "backup.backToLive": "Live board",
  "backup.backToLiveTitle": "Return to the editable live board",
  "backup.readOnlyBarAria": "Read-only backup view",
  "backup.readOnlyBanner":
    "Viewing backup at revision {rev} (read-only). Edits are disabled.",
  "backup.promote": "Restore this version",
  "backup.promoteTitle":
    "Replace the live board with this backup; collaborators receive the new state",
  "backup.promoteConfirm":
    "Restore this backup as the live board? The current live version will be replaced for everyone connected. This cannot be undone from here (a new backup will form after more edits).",
  "backup.promoteFailed": "Could not restore this backup. Try again.",
  "backup.promoting": "Restoring…",
  "backup.statusReadOnly": "Read-only backup",
  "backup.duplicateBoard": "Duplicate board",
  "backup.duplicateBoardTitle":
    "Create a new board with the same content (new URL / ID)",
  "backup.duplicateFailed": "Could not duplicate the board. Try again.",
  "backup.duplicating": "Duplicating…",
  "dock.dragHandleAria": "Drag to move tools palette",
  "dock.dockTitle": "Dock tools to the left edge",

  "snap.label": "Snap to grid",
  "snap.hint":
    "When on, moving and resizing snaps to the 24px board grid. Preference is saved in this browser.",

  "tool.select": "Select",
  "tool.postit": "Post-it",
  "tool.rect": "Rectangle",
  "tool.text": "Text",
  "tool.pen": "Pen",
  "tool.hintSelect":
    "Select (V or 1). Drag on empty canvas: rectangular selection. Shift/⌘/Ctrl+marquee: add to selection. Shift/⌘/Ctrl+click: multi-select. ⌘A/Ctrl+A: select all. Space+drag or trackpad two-finger: pan. Pinch or Ctrl+wheel: zoom. ⌫/Del: delete. ⌘C/⌘V: copy/paste. Esc: select tool.",
  "tool.hintPostit":
    "Post-it (N or 2). Click empty canvas to add. Edge hover selects like Select tool.",
  "tool.hintRect":
    "Rectangle (R or 3). Click empty canvas to add. Edge hover selects like Select tool.",
  "tool.hintText":
    "Text (T or 4). Click empty canvas to add. Edge hover selects like Select tool.",
  "tool.hintPen":
    "Pen (P or 5). Draw on empty canvas. Edge hover selects like Select tool.",

  "history.undo": "Undo",
  "history.undoTitle": "Undo — ⌘Z / Ctrl+Z",
  "history.redo": "Redo",
  "history.redoTitle": "Redo — ⌘⇧Z / Ctrl+⇧Z / Ctrl+Y",

  "rect.corners": "Rect corners",
  "rect.rounded": "Rounded",
  "rect.roundedTitle":
    "Rounded corners for new rectangles and selected rects (O)",
  "rect.fillColor": "Rectangle fill",
  "rect.fillCustom": "Custom fill color",
  "rect.strokePenColor": "Border & pen color",
  "rect.strokePenCustom": "Custom border and pen color",

  "sticky.color": "Sticky color",

  "typo.font": "Font",
  "typo.size": "Size",
  "typo.textColor": "Text color",
  "typo.customColor": "Custom text color",
  "typo.horizontal": "Horizontal",
  "typo.vertical": "Vertical",
  "typo.current": "Current",

  "link.open": "Open link",
  "link.openTitle": "Open link",
  "link.openAria": "Open link",
  "link.placeholder": "https://…",

  "layer.forward": "Forward",
  "layer.backward": "Back",
  "layer.forwardTitle": "Bring forward — ⌘] / Ctrl+]",
  "layer.backwardTitle": "Send backward — ⌘[ / Ctrl+[",
  "layer.lockSelection": "Lock",
  "layer.lockSelectionTitle": "Lock all selected items",
  "layer.unlockSelection": "Unlock",
  "layer.unlockSelectionTitle": "Unlock all selected items",

  "layer.alignTop": "Align top",
  "layer.alignTopTitle": "Align tops of selected items to the topmost edge",
  "layer.alignBottom": "Align bottom",
  "layer.alignBottomTitle":
    "Align bottoms of selected items to the bottommost edge",
  "layer.alignLeft": "Align left",
  "layer.alignLeftTitle":
    "Align left edges of selected items to the leftmost edge",
  "layer.alignRight": "Align right",
  "layer.alignRightTitle":
    "Align right edges of selected items to the rightmost edge",
  "layer.centerH": "Center H",
  "layer.centerHTitle": "Center selected items horizontally as a group",
  "layer.centerV": "Center V",
  "layer.centerVTitle": "Center selected items vertically as a group",
  "layer.distributeH": "Distribute H",
  "layer.distributeHTitle":
    "Equal horizontal spacing between items (three or more)",
  "layer.distributeV": "Distribute V",
  "layer.distributeVTitle":
    "Equal vertical spacing between items (three or more)",
  "layer.alignGroupAria": "Align and distribute selection",

  "canvas.aria": "Whiteboard canvas",
  "canvas.copyLink": "Copy link",
  "canvas.copyLinkTitle": "Copy board URL — ⌘⇧L / Ctrl+⇧L",

  "lock.unlockTitle": "Unlock — move, resize, and edit",
  "lock.lockTitle": "Lock — prevent move, resize, and edit",
  "lock.unlockAria": "Unlock item",
  "lock.lockAria": "Lock item",

  "image.invalid": "Invalid image",

  "defaults.note": "Note",
  "defaults.label": "Label",

  "opt.yellow": "Yellow",
  "opt.pink": "Pink",
  "opt.blue": "Blue",
  "opt.green": "Green",
  "opt.purple": "Purple",
  "opt.orange": "Orange",
  "opt.dmSans": "DM Sans",
  "opt.georgia": "Georgia",
  "opt.monospace": "Monospace",
  "opt.systemUi": "System UI",
  "opt.baskerville": "Baskerville",
  "opt.light": "Light",
  "opt.dark": "Dark",
  "opt.red": "Red",
  "opt.lilac": "Lilac",
  "opt.placementLeft": "Left",
  "opt.placementCenter": "Center",
  "opt.placementRight": "Right",
  "opt.placementTop": "Top",
  "opt.placementMiddle": "Middle",
  "opt.placementBottom": "Bottom",
} as const;

export type MessageKey = keyof typeof EN_MESSAGES;

export const FR_MESSAGES: Record<MessageKey, string> = {
  "doc.title": "Tableau blanc collaboratif",

  "home.title": "Tableau blanc collaboratif",
  "home.subtitle": "Ouvrez un tableau, partagez l’URL — sans compte.",
  "home.newBoard": "Nouveau tableau",

  "name.title": "Votre nom",
  "name.subtitle": "Visible des collaborateurs près des curseurs.",
  "name.placeholder": "ex. Alex",
  "name.continue": "Continuer",
  "name.anonymous": "Anonyme",

  "lang.label": "Langue",
  "lang.en": "English",
  "lang.fr": "Français",

  "board.live": "En direct",
  "board.connecting": "Connexion…",
  "board.idLine": "tableau {id}",
  "board.revLine": "rév. {rev}",

  "view.zoomToFit": "Tout voir",
  "view.zoomToFitTitle": "Zoom et panoramique pour afficher tous les éléments",
  "view.birdEyeAria": "Aperçu du tableau — cliquer pour centrer la vue",
  "view.birdEyeTitle": "Aperçu : cliquer pour déplacer la vue vers la zone",

  "dock.tools": "Outils",
  "dock.history": "Historique",
  "dock.appearance": "Apparence",
  "dock.layer": "Calque",
  "dock.boardToolsAria": "Outils du tableau",
  "dock.attrsAria": "Apparence et calque",
  "dock.subpanelFont": "Police",
  "dock.subpanelFontTitle": "Famille et taille de police",
  "dock.subpanelPlacement": "Position",
  "dock.subpanelPlacementTitle": "Alignement du texte dans l’élément",
  "dock.subpanelLayer": "Calques",
  "dock.subpanelLayerTitle": "Ordre, aligner et répartir",
  "backup.section": "Tableau",
  "backup.openPicker": "Anciennes sauvegardes…",
  "backup.openPickerTitle": "Ouvrir une sauvegarde (lecture seule)",
  "backup.modalTitle": "Sauvegardes",
  "backup.close": "Fermer",
  "backup.empty":
    "Pas encore de sauvegarde. Le serveur enregistre un instantané tous les 100 changements (révisions 100, 200, …).",
  "backup.openRev": "Révision {rev}",
  "backup.listLoading": "Chargement des sauvegardes…",
  "backup.listFailed": "Impossible de charger la liste des sauvegardes.",
  "backup.loading": "Chargement de la sauvegarde…",
  "backup.loadFailed": "Impossible de charger cette sauvegarde.",
  "backup.backToLive": "Tableau en direct",
  "backup.backToLiveTitle": "Revenir au tableau modifiable",
  "backup.readOnlyBarAria": "Vue sauvegarde en lecture seule",
  "backup.readOnlyBanner":
    "Sauvegarde révision {rev} (lecture seule). Les modifications sont désactivées.",
  "backup.promote": "Restaurer cette version",
  "backup.promoteTitle":
    "Remplacer le tableau en direct par cette sauvegarde ; les collaborateurs reçoivent le nouvel état",
  "backup.promoteConfirm":
    "Restaurer cette sauvegarde comme tableau en direct ? La version actuelle sera remplacée pour toutes les personnes connectées. Vous ne pourrez pas annuler depuis ici (une nouvelle sauvegarde se créera après d’autres modifications).",
  "backup.promoteFailed": "Échec de la restauration. Réessayez.",
  "backup.promoting": "Restauration…",
  "backup.statusReadOnly": "Sauvegarde (lecture seule)",
  "backup.duplicateBoard": "Dupliquer le tableau",
  "backup.duplicateBoardTitle":
    "Créer un nouveau tableau avec le même contenu (nouvelle URL / ID)",
  "backup.duplicateFailed": "Impossible de dupliquer le tableau. Réessayez.",
  "backup.duplicating": "Duplication…",
  "dock.dragHandleAria": "Glisser pour déplacer la palette d’outils",
  "dock.dockTitle": "Ancrer les outils à gauche",

  "snap.label": "Aligner sur la grille",
  "snap.hint":
    "Activé : déplacement et redimensionnement alignés sur la grille 24px du tableau. Réglage enregistré dans ce navigateur.",

  "tool.select": "Sélection",
  "tool.postit": "Post-it",
  "tool.rect": "Rectangle",
  "tool.text": "Texte",
  "tool.pen": "Stylo",
  "tool.hintSelect":
    "Sélection (V ou 1). Glisser sur le vide : sélection rectangulaire. Maj/⌘/Ctrl+sélection : ajouter à la sélection. Maj/⌘/Ctrl+clic : multi-sélection. ⌘A/Ctrl+A : tout sélectionner. Espace+glisser ou piste tactile deux doigts : panoramique. Pincement ou molette+Ctrl : zoom. ⌫/Suppr : supprimer. ⌘C/⌘V : copier/coller. Échap : outil sélection.",
  "tool.hintPostit":
    "Post-it (N ou 2). Clic sur le vide pour ajouter. Au bord : sélection comme l’outil Sélection.",
  "tool.hintRect":
    "Rectangle (R ou 3). Clic sur le vide pour ajouter. Au bord : sélection comme l’outil Sélection.",
  "tool.hintText":
    "Texte (T ou 4). Clic sur le vide pour ajouter. Au bord : sélection comme l’outil Sélection.",
  "tool.hintPen":
    "Stylo (P ou 5). Dessiner sur le vide. Au bord : sélection comme l’outil Sélection.",

  "history.undo": "Annuler",
  "history.undoTitle": "Annuler — ⌘Z / Ctrl+Z",
  "history.redo": "Rétablir",
  "history.redoTitle": "Rétablir — ⌘⇧Z / Ctrl+⇧Z / Ctrl+Y",

  "rect.corners": "Coins du rectangle",
  "rect.rounded": "Arrondis",
  "rect.roundedTitle":
    "Coins arrondis pour les nouveaux rectangles et les rectangles sélectionnés (O)",
  "rect.fillColor": "Remplissage du rectangle",
  "rect.fillCustom": "Couleur de remplissage personnalisée",
  "rect.strokePenColor": "Contour et trait du stylo",
  "rect.strokePenCustom": "Couleur personnalisée (contour et stylo)",

  "sticky.color": "Couleur du post-it",

  "typo.font": "Police",
  "typo.size": "Taille",
  "typo.textColor": "Couleur du texte",
  "typo.customColor": "Couleur du texte personnalisée",
  "typo.horizontal": "Horizontal",
  "typo.vertical": "Vertical",
  "typo.current": "Actuel",

  "link.open": "Ouvrir le lien",
  "link.openTitle": "Ouvrir le lien",
  "link.openAria": "Ouvrir le lien",
  "link.placeholder": "https://…",

  "layer.forward": "Devant",
  "layer.backward": "Derrière",
  "layer.forwardTitle": "Mettre au premier plan — ⌘] / Ctrl+]",
  "layer.backwardTitle": "Mettre en arrière-plan — ⌘[ / Ctrl+[",
  "layer.lockSelection": "Verrouiller",
  "layer.lockSelectionTitle": "Verrouiller toute la sélection",
  "layer.unlockSelection": "Déverrouiller",
  "layer.unlockSelectionTitle": "Déverrouiller toute la sélection",

  "layer.alignTop": "Aligner haut",
  "layer.alignTopTitle":
    "Aligner les bords supérieurs sur le plus haut de la sélection",
  "layer.alignBottom": "Aligner bas",
  "layer.alignBottomTitle":
    "Aligner les bords inférieurs sur le plus bas de la sélection",
  "layer.alignLeft": "Aligner gauche",
  "layer.alignLeftTitle":
    "Aligner les bords gauches sur le plus à gauche de la sélection",
  "layer.alignRight": "Aligner droite",
  "layer.alignRightTitle":
    "Aligner les bords droits sur le plus à droite de la sélection",
  "layer.centerH": "Centrer H",
  "layer.centerHTitle": "Centrer horizontalement le groupe sélectionné",
  "layer.centerV": "Centrer V",
  "layer.centerVTitle": "Centrer verticalement le groupe sélectionné",
  "layer.distributeH": "Répartir H",
  "layer.distributeHTitle":
    "Espacement horizontal égal entre les éléments (au moins trois)",
  "layer.distributeV": "Répartir V",
  "layer.distributeVTitle":
    "Espacement vertical égal entre les éléments (au moins trois)",
  "layer.alignGroupAria": "Aligner et répartir la sélection",

  "canvas.aria": "Toile du tableau blanc",
  "canvas.copyLink": "Copier le lien",
  "canvas.copyLinkTitle": "Copier l’URL du tableau — ⌘⇧L / Ctrl+⇧L",

  "lock.unlockTitle": "Déverrouiller — déplacer, redimensionner et modifier",
  "lock.lockTitle": "Verrouiller — empêcher déplacement, redimensionnement et modification",
  "lock.unlockAria": "Déverrouiller l’élément",
  "lock.lockAria": "Verrouiller l’élément",

  "image.invalid": "Image invalide",

  "defaults.note": "Note",
  "defaults.label": "Étiquette",

  "opt.yellow": "Jaune",
  "opt.pink": "Rose",
  "opt.blue": "Bleu",
  "opt.green": "Vert",
  "opt.purple": "Violet",
  "opt.orange": "Orange",
  "opt.dmSans": "DM Sans",
  "opt.georgia": "Georgia",
  "opt.monospace": "Chasse fixe",
  "opt.systemUi": "Interface système",
  "opt.baskerville": "Baskerville",
  "opt.light": "Clair",
  "opt.dark": "Foncé",
  "opt.red": "Rouge",
  "opt.lilac": "Lilas",
  "opt.placementLeft": "Gauche",
  "opt.placementCenter": "Centre",
  "opt.placementRight": "Droite",
  "opt.placementTop": "Haut",
  "opt.placementMiddle": "Milieu",
  "opt.placementBottom": "Bas",
};

export function pickMessages(locale: Locale) {
  return locale === "fr" ? FR_MESSAGES : EN_MESSAGES;
}

export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const table = pickMessages(locale);
  let s = table[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      s = s.replaceAll(`{${k}}`, String(v));
    }
  }
  return s;
}

export function detectLocaleFromNavigator(): Locale {
  if (typeof navigator === "undefined") return "en";
  const n = navigator.language.toLowerCase();
  return n.startsWith("fr") ? "fr" : "en";
}
