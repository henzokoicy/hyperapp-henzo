# Dossier « design » : le look de la Super App, à donner à une IA

Contenu de `look-henzo/` :
- `SKILL.md` : la description complète du look (couleurs, formes, briques, interdits). C'est aussi un « skill » prêt pour Claude : copie le dossier `look-henzo` dans `.claude/skills/` d'un projet, et Claude le reprend tout seul quand tu parles de « mon style ».
- `tokens.css` : les couleurs et tous les composants en CSS, à copier tel quel dans un projet.
- `exemple.html` : un écran d'exemple qui reproduit celui du coffre « Prochain Studio » (ouvre-le dans un navigateur : c'est l'étalon visuel).
- `PROMPT-A-COLLER.md` : un texte court à coller au début d'une conversation avec n'importe quelle IA (ChatGPT, Gemini, Claude, Lovable…).

Comment l'utiliser avec une autre IA : colle le texte de `PROMPT-A-COLLER.md`, joins `tokens.css` et `exemple.html`, puis dis ce que tu veux (« fais-moi la page des tarifs »).
Si tu changes un jour le look de la Super App, mets aussi à jour ces fichiers (couleurs dans `theme.css`, bloc `[data-theme="graphite"]`).
