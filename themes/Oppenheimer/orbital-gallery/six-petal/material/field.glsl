// Integrate light through the original volume, in order from near to far.
vec3 screen = 1.09 * (uv.x * horizontal + uv.y * vertical);
vec3 light = vec3(0.);
float transmission = 1.;
const float stepSize = .01025;
for (int i = 0; i < 232; i++) {
    vec3 p = screen + eye * (1.18 - float(i) * stepSize);
    float d = density(p);
    if (d < .012) continue;

    float r = length(p);
    vec3 direction = p / max(r, .12);
    // Broad folds follow the petal out from its root. Only their light varies.
    vec3 flow = direction + .17*p.zxy + .065*sin(4.*p.yzx + vec3(.2,.8,1.3));
    float fold = noiseAt(flow*.057 + vec3(.32,.73,.11));
    float pocket = smoothstep(.23, .72, .67*fold + .33*noiseAt(p*.058 + .43));
    float warm = smoothstep(-.40, .46, .46*sin(3.9*p.x - 2.6*p.z + 1.6*p.y + .6) + .24*p.x);
    warm = .40*warm + .60*smoothstep(-.25,.25,direction.x*direction.z + .10*direction.x);
    vec3 dusk = mix(vec3(.16,.18,.33), vec3(.39,.21,.23), warm);
    vec3 tint = mix(vec3(.39,.55,.69), vec3(1.,.55,.22), warm);
    vec3 pearl = mix(vec3(.70,.84,.92), vec3(1.,.85,.61), warm);

    // Low density transmits the engraved plate. Dense pockets emit and absorb more.
    float body = d*d * (.18 + .82*pocket);
    // The six density peaks lie in the xz plane. Light gathers in curved sheets
    // along them. The radial node between lobes masks the change of local axis.
    bool polar = direction.z*direction.z > .20;
    vec3 axis = polar ? vec3(sign(p.x)*.5164, 0., sign(p.z)*.8564) : vec3(sign(p.x),0.,0.);
    float along = dot(p, axis);
    float across = dot(p, vec3(-axis.z, 0., axis.x));
    float fan = (across + .28*p.y*p.y + .044*sin(5.4*along + 2.*p.y)) / (.08 + .37*along);
    float ribbonOffset = (fan+.27+.16*sin(4.4*along))/.33;
    float ribbon = exp(-ribbonOffset*ribbonOffset);
    float silk = noiseAt(vec3(fan*.54 + .23, .017*along + .45, .076*p.y + .31));
    float seam = pow(smoothstep(.33,.90,silk), 2.);
    float inward = exp(-9.*(along-.38)*(along-.38));
    float core = pow(d, 1.7) * (.10 + .90*pocket) * (.27 + .73*inward);
    vec3 source = body * mix(dusk, tint, smoothstep(.2,.8,d)) * .73;
    source += core * (1.2 + 5.8*ribbon + 1.2*seam)
            * mix(tint, pearl, .60*ribbon*inward) * (.48 + 1.8*warm);

    // At a grazing angle the eye sees a longer path through the thin luminous veil.
    // A broad shoulder and a finer fold share the clean material's boundary density.
    float boundary = .5 * (EDGE_LOW + EDGE_HIGH);
    float offset = (d - boundary) / (EDGE_HIGH - EDGE_LOW);
    float shoulder = exp(-2.*offset*offset);
    if (shoulder > .008) {
        const float h = .021;
        vec3 gradient = vec3(density(p+vec3(h,0,0)) - density(p-vec3(h,0,0)),
                             density(p+vec3(0,h,0)) - density(p-vec3(0,h,0)),
                             density(p+vec3(0,0,h)) - density(p-vec3(0,0,h)));
        float facing = abs(dot(gradient,eye)) / max(length(gradient), .00001);
        float grazing = pow(1.-min(1.,facing), 1.6);
        float fineFold = noiseAt(flow*vec3(.22,.37,.26) + .23);
        float veil = shoulder * (.06 + .57*grazing);
        float lip = exp(-48.*offset*offset) * grazing;
        float edgeLight = .18 + .65*pocket + .52*ribbon + .36*inward;
        source += edgeLight * (.61 + .55*fineFold + .38*seam)
                * (veil*tint + 4.0*lip*mix(tint,pearl,.47));
    }

    float tau = stepSize * (.13*d + 1.62*body + .32*core);
    light += transmission * source * stepSize;
    transmission *= exp(-tau);
}
pixel = vec4(transmission*plate() + (1.-exp(-light)), 1.);
