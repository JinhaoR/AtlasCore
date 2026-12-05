// Fixed six-petal study. Both walls of the same density surface transmit light.
vec3 screen = 1.09 * (uv.x * horizontal + uv.y * vertical);
vec3 key = normalize(-0.54 * horizontal + 0.72 * vertical + 0.62 * eye);
vec3 reflection = normalize(key + eye);
vec3 emission = vec3(0.);
float through = 1., previous = 0.;
for (int j = 0; j < 116; j++) {
    vec3 p = screen + eye * (1.18 - float(j) * .0205);
    float d = density(p);
    // Same midpoint as the clean gallery sculpture, with a 25% wider edge ramp.
    float wall = smoothstep(EDGE_LOW, EDGE_HIGH, d);
    float entry = max(wall - previous, 0.), exitWall = max(previous - wall, 0.);
    previous = wall;
    if (entry + exitWall + d < .0001) continue;

    float warm = smoothstep(-.38, .43, .46*sin(3.9*p.x - 2.6*p.z + 1.6*p.y + .6) + .24*p.x);
    vec3 color = mix(vec3(.29,.44,.63), vec3(1.,.41,.10), warm);
    vec3 light = color * d * .006;
    if (entry + exitWall > .0001) {
        const float h = .018;
        vec3 n = vec3(density(p-vec3(h,0,0)) - density(p+vec3(h,0,0)),
                      density(p-vec3(0,h,0)) - density(p+vec3(0,h,0)),
                      density(p-vec3(0,0,h)) - density(p+vec3(0,0,h)));
        n /= max(length(n), .00001);
        float facing = abs(dot(n, eye));
        float rim = pow(1. - clamp(facing, 0., 1.), 2.0);
        float keyLight = max(dot(n, key), 0.);
        float highlight = pow(max(dot(n, reflection), 0.), 18.);
        vec3 pearl = mix(vec3(.72,.83,.95), vec3(1.,.84,.56), warm);
        light += entry * (color * (.105 + .71*keyLight*keyLight) + pearl * (.76*rim + .70*highlight));
        light += exitWall * color * (.085 + .48*rim);
    }
    emission += through * light;
    through *= exp(-FRONT_TAU*entry - BACK_TAU*exitWall - BODY_TAU*d);
}
pixel = vec4(plate()*through + (1.-exp(-emission*1.35)), 1.);
