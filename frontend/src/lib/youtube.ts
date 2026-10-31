/**
 * Reproductor embebido. Va por youtube-nocookie: YouTube no deja cookies de
 * seguimiento hasta que la persona le da play.
 */
export const urlEmbed = (youtubeId: string) =>
  `https://www.youtube-nocookie.com/embed/${youtubeId}`;

/** Miniatura del video (320×180), para listas. */
export const urlMiniatura = (youtubeId: string) =>
  `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`;
