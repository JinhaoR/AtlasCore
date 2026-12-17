// Ordered classic sources are also loaded directly from disk by the art study.
// Include the imported Home artwork in the reviewer sources alongside those scripts.
const root='themes/Oppenheimer', gallery=root+'/orbital-gallery', field=gallery+'/particle-field';
export const orbitalSources=[gallery+'/fields.js', field+'/sampling.js', field+'/sequence.js',
  field+'/renderer.js',field+'/player.js',root+'/appearance.js',root+'/home.js'];
export const homeArtSources=['home-art.js','deposition.js','dotted-grid.js']
  .map(name=>root+'/layers/'+name);
