// Ordered classic sources are also loaded directly from disk by the art study.
// Only these theme scripts are included in the shipping bundle and reviewer ZIP.
const root='themes/Oppenheimer', gallery=root+'/orbital-gallery', field=gallery+'/particle-field';
export const orbitalSources=[gallery+'/fields.js', field+'/sampling.js', field+'/sequence.js',
  field+'/renderer.js',field+'/player.js',root+'/appearance.js',root+'/home.js'];
