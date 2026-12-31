import { forCalculation } from "./defaults.js";
import { area, edges, strips } from "./footprint.js";
import { zone, surface, inspect } from "./review.js";
import { start } from "./thermal.js";
import { ventilated } from "./openings.js";
import { reversed } from "./shared.js";
import { roofData } from "./constructions.js";
import { rnd } from "./room.js";

export const climate = {
  lat: -18.85,
  lon: -41.95,
  utc: -3,
  alt: 170,
  day: 21,
  month: 1,
  dry: 35,
  wet: 24,
  range: 10,
  wind: 2,
  ground: 23,
  target: 24,
  activity: 120,
};
const sorted = (values) => [...new Set(values.map(rnd))].sort((a, b) => a - b);
const inside = (r, x, y) =>
  r.some(
    (s) =>
      s.x < x && s.y < y && s.x + s.largura > x && s.y + s.profundidade > y,
  );
const round = (v) => Math.round(v * 1e6) / 1e6;
const attr = "zone_or_zonelist_or_space_or_spacelist_name";
export function energyModel(levels, settings = {}, legacy = false) {
  const c = { ...climate, ...settings };
  if (!levels.flat().length) throw Error("Projeto vazio.");
  if (!validClimate(c)) throw Error("Confira a data e os bulbos seco e úmido.");
  const prepared = legacy ? { levels, report: [] } : forCalculation(levels, c);
  levels = prepared.levels;
  const obj = {},
    warnings = new Set(),
    mapped = new Map(),
    cache = new Map(),
    materialCache = new Map();
  const put = (type, name, value) => {
    (obj[type] ??= {})[name] = value;
    return name;
  };
  const warn = (s) => warnings.add(s);
  const rows = inspect(levels);
  for (const row of rows) {
    if (row.items.some((a) => a.kind === "Geometria"))
      throw Error(
        "Resolva as frestas ou conflitos de vãos antes de exportar. " +
          row.r.nome,
      );
    if (row.up.total > row.up.linked || row.down.total > row.down.linked)
      throw Error(
        "Confirme as lajes e confira as cotas entre pavimentos em Revisão.",
      );
    if (row.items.some((a) => a.kind === "Materiais"))
      warn(
        "Inclui composições de exemplo para superfícies sem dados ou ainda não verificadas.",
      );
    if (legacy && row.items.some((a) => a.kind === "Uso"))
      warn(
        "Uso incompleto. Campos vazios de potência, pessoas e vazão valem zero. Sem horário, operação contínua. Sem perfil, resfriamento ideal com meta geral.",
      );
  }
  const { report } = prepared;
  for (const a of report) {
    if (a.missing.length)
      throw Error(
        a.room + " · informe " + a.missing.join(", ") + " em Uso e zona.",
      );
    if (a.fallback.length)
      warn(
        "As lacunas usam o perfil de cada ambiente. Confira ocupação, equipamentos e ar externo.",
      );
    if (a.walls.length || a.internal.length)
      warn(
        "Partes sem vizinho e sem condição definida seguem a hipótese de exposição de cada ambiente.",
      );
    if (a.roof)
      warn(
        "Cobertura indefinida usa fibrocimento e forro de PVC na parcela sem laje.",
      );
    if (a.floor)
      warn(
        "Base indefinida usa solo no térreo e exterior nos demais níveis, fora das lajes.",
      );
  }
  put("Version", "Version 1", { version_identifier: "25.1" });
  put("Building", "Vao", { solar_distribution: "FullExterior" });
  put("GlobalGeometryRules", "Geometry", {
    starting_vertex_position: "UpperLeftCorner",
    vertex_entry_direction: "Counterclockwise",
    coordinate_system: "World",
  });
  put("Site:Location", "Site", {
    latitude: c.lat,
    longitude: c.lon,
    time_zone: c.utc,
    elevation: c.alt,
  });
  put(
    "Site:GroundTemperature:BuildingSurface",
    "Ground",
    Object.fromEntries(
      "january february march april may june july august september october november december"
        .split(" ")
        .map((m) => [m + "_ground_temperature", c.ground]),
    ),
  );
  put("SimulationControl", "Run", {
    do_zone_sizing_calculation: "No",
    do_system_sizing_calculation: "No",
    do_plant_sizing_calculation: "No",
    run_simulation_for_sizing_periods: "Yes",
    run_simulation_for_weather_file_run_periods: "No",
  });
  put("SizingPeriod:DesignDay", "Summer", {
    month: c.month,
    day_of_month: c.day,
    day_type: "SummerDesignDay",
    maximum_dry_bulb_temperature: c.dry,
    daily_dry_bulb_temperature_range: c.range,
    humidity_condition_type: "WetBulb",
    wetbulb_or_dewpoint_at_maximum_dry_bulb: c.wet,
    wind_speed: c.wind,
    wind_direction: 0,
    solar_model_indicator: "ASHRAEClearSky",
    sky_clearness: 1,
    barometric_pressure: Math.round(
      101325 * (1 - 2.25577e-5 * c.alt) ** 5.25588,
    ),
  });
  put("Timestep", "Step", { number_of_timesteps_per_hour: 6 });
  put("OutputControl:Files", "Results", { output_csv: "Yes" });
  put("ScheduleTypeLimits", "Any", { numeric_type: "Continuous" });
  const constant = (name, hourly_value) =>
    put("Schedule:Constant", name, {
      schedule_type_limits_name: "Any",
      hourly_value,
    });
  constant("Cooling", 2);
  constant("Activity", c.activity);
  constant("Off", 0);
  const sid = (k, n) => "P" + k + "R" + (n + 1);
  const groups = new Map();
  for (const { r, k, n } of rows) {
    const z = zone(r, k, n);
    if (!groups.has(z)) groups.set(z, []);
    groups.get(z).push({ r, k, n });
  }
  const zoneIDs = new Map();
  for (const [key, members] of groups) {
    const name = "Z" + (mapped.size + 1);
    mapped.set(
      name,
      members.length === 1 && !members[0].r.uso?.zona
        ? key + " · " + members[0].r.nome
        : key,
    );
    const vol = members.reduce((s, { r }) => s + area(r) * r.altura, 0);
    put("Zone", name, {
      volume: vol,
      floor_area: members.reduce((s, { r }) => s + area(r), 0),
    });
    let air = 0,
      profile;
    for (const { r, k, n } of members) {
      const u = r.uso || {},
        space = sid(k, n);
      zoneIDs.set(space, name);
      put("Space", space, {
        zone_name: name,
        volume: area(r) * r.altura,
        floor_area: area(r),
        ceiling_height: r.altura,
      });
      const p = [
        u.estado === "Sem climatização",
        u.temperatura ?? c.target,
        u.umidade ?? null,
        u.inicio ?? 0,
        u.fim ?? 24,
      ];
      if (profile && JSON.stringify(profile) !== JSON.stringify(p))
        throw Error("Horários ou metas incompatíveis na zona " + key);
      profile = p;
      air += u.ar || 0;
      if (u.exaustao || u.reposicao)
        warn(
          "Exaustão e reposição especializadas exigem balanço externo. Só o ar externo informado entra no sistema ideal.",
        );
      const sched = "Use" + name;
      if (u.pessoas)
        put("People", "People" + space, {
          [attr]: space,
          number_of_people_schedule_name: sched,
          number_of_people: u.pessoas,
          activity_level_schedule_name:
            !legacy && u.atividade !== c.activity
              ? constant("Met" + u.atividade, u.atividade)
              : "Activity",
        });
      if (u.luz)
        put("Lights", "Lights" + space, {
          [attr]: space,
          schedule_name: sched,
          lighting_level: u.luz,
          fraction_radiant: 0.4,
          fraction_visible: 0.2,
        });
      if (u.equip)
        put("ElectricEquipment", "Equip" + space, {
          [attr]: space,
          schedule_name: sched,
          design_level: u.equip,
        });
    }
    const [passive, target, rh, begin, end] = profile;
    const time = (h) => "Until: " + String(h).padStart(2, "0") + ":00";
    const schedule = put("Schedule:Compact", "Use" + name, {
      schedule_type_limits_name: "Any",
      data: [
        "Through: 12/31",
        "For: AllDays",
        ...(begin > end
          ? [time(end), 1, time(begin), 0, time(24), 1]
          : [
              ...(begin ? [time(begin), 0] : []),
              time(end),
              1,
              ...(end < 24 ? [time(24), 0] : []),
            ]),
      ].map((field) => ({ field })),
    });
    if (passive) {
      if (air) warn("Ar externo de zonas sem sistema não foi modelado.");
      continue;
    }
    const base = "Ideal" + name;
    put("ThermostatSetpoint:SingleCooling", "Cool" + name, {
      setpoint_temperature_schedule_name: constant("Target" + name, target),
    });
    put("ZoneControl:Thermostat", "Stat" + name, {
      zone_or_zonelist_name: name,
      control_type_schedule_name: "Cooling",
      control_1_object_type: "ThermostatSetpoint:SingleCooling",
      control_1_name: "Cool" + name,
    });
    if (rh)
      put("ZoneControl:Humidistat", "Humidity" + name, {
        zone_name: name,
        humidifying_relative_humidity_setpoint_schedule_name: "Off",
        dehumidifying_relative_humidity_setpoint_schedule_name: constant(
          "RH" + name,
          rh,
        ),
      });
    if (air) {
      put("OutdoorAir:Node", name + "OA", {});
      put("DesignSpecification:OutdoorAir", name + "Air", {
        outdoor_air_method: "Flow/Zone",
        outdoor_air_flow_per_zone: air / 3600,
      });
    }
    put("ZoneHVAC:IdealLoadsAirSystem", base, {
      availability_schedule_name: schedule,
      zone_supply_air_node_name: name + "Supply",
      heating_availability_schedule_name: "Off",
      dehumidification_control_type: rh ? "Humidistat" : "None",
      humidification_control_type: "None",
      ...(air
        ? {
            design_specification_outdoor_air_object_name: name + "Air",
            outdoor_air_inlet_node_name: name + "OA",
          }
        : {}),
    });
    put("ZoneHVAC:EquipmentConnections", "Connections" + name, {
      zone_name: name,
      zone_conditioning_equipment_list_name: "List" + name,
      zone_air_inlet_node_or_nodelist_name: name + "Supply",
      zone_air_node_name: name + "AirNode",
      zone_return_air_node_or_nodelist_name: name + "Return",
    });
    put("ZoneHVAC:EquipmentList", "List" + name, {
      equipment: [
        {
          zone_equipment_object_type: "ZoneHVAC:IdealLoadsAirSystem",
          zone_equipment_name: base,
          zone_equipment_cooling_sequence: 1,
          zone_equipment_heating_or_no_load_sequence: 1,
        },
      ],
    });
  }
  for (const variable_name of [
    "Zone Ideal Loads Supply Air Total Cooling Rate",
    "Zone Ideal Loads Supply Air Sensible Cooling Rate",
    "Zone Mean Air Temperature",
  ])
    put("Output:Variable", variable_name, {
      key_value: "*",
      variable_name,
      reporting_frequency: "Timestep",
    });
  function construction(d) {
    const key = JSON.stringify(d);
    if (cache.has(key)) return cache.get(key);
    const name = "C" + (cache.size + 1),
      layers = {};
    if (d.modelo === "Vidro") {
      layers.outside_layer = put(
        "WindowMaterial:SimpleGlazingSystem",
        name + "G",
        {
          u_factor: d.U,
          solar_heat_gain_coefficient: d.SHGC,
          visible_transmittance: d.TV,
        },
      );
    } else {
      const series =
        d.modelo === "Camadas" ? d.camadas : [{ R: 1 / d.U - d.Rsi - d.Rse }];
      if (series.length > 10)
        throw Error("Confira o limite de dez camadas por construção.");
      series.forEach((l, i) => {
        const props = {
          roughness: l.rugosidade || "MediumRough",
          thermal_absorptance: l.termica ?? 0.9,
          solar_absorptance: l.solar ?? 0.6,
          visible_absorptance: l.visivel ?? 0.6,
        };
        const matKey = JSON.stringify(l);
        if (materialCache.has(matKey)) {
          layers[i ? "layer_" + (i + 1) : "outside_layer"] =
            materialCache.get(matKey);
          return;
        }
        const tag = name + "L" + i;
        materialCache.set(matKey, tag);
        if (l.modo === "Maciça")
          put("Material", tag, {
            ...props,
            thickness: l.mm / 1000,
            conductivity: l.k,
            density: l.rho,
            specific_heat: l.cp,
          });
        else {
          if (!(l.R > 0))
            throw Error(
              "U incompatível com os filmes superficiais informados.",
            );
          put("Material:NoMass", tag, { ...props, thermal_resistance: l.R });
        }
        layers[i ? "layer_" + (i + 1) : "outside_layer"] = tag;
      });
    }
    cache.set(key, name);
    return put("Construction", name, layers);
  }
  const angle = ((levels.flat()[0].azimute - 180) * Math.PI) / 180,
    cs = Math.cos(angle),
    sn = Math.sin(angle);
  const vertex = ([x, y, z]) => ({
    vertex_x_coordinate: round(x * cs + y * sn),
    vertex_y_coordinate: round(y * cs - x * sn),
    vertex_z_coordinate: round(z),
  });
  let base = 0,
    serial = 0;
  const surfaces = new Map(),
    windows = new Map();
  function pair(dict, key, name, v) {
    const a = dict.get(key);
    if (a) {
      a.v.outside_boundary_condition_object = name;
      v.outside_boundary_condition_object = a.name;
      dict.delete(key);
    } else dict.set(key, { v, name });
  }
  function polygonKey(points) {
    return points
      .map((p) => p.map(rnd).join(","))
      .sort()
      .join("|");
  }
  for (const [k, rs] of levels.entries()) {
    for (const [n, r] of rs.entries()) {
      const room = sid(k, n),
        zid = zoneIDs.get(room);
      function mass(data, size) {
        warn(
          "Divisórias da mesma zona são massa interna pela área líquida de uma face. Vãos internos não separam o ar da zona.",
        );
        if (size > 0.0001)
          put("InternalMass", room + "M" + ++serial, {
            construction_name: construction(data),
            space_or_spacelist_name: room,
            surface_area: round(size),
          });
      }
      function face(type, pts, d, bc) {
        const name = room + "S" + ++serial,
          outside = bc === "Outdoors";
        const v = {
          zone_name: zid,
          space_name: room,
          surface_type: type,
          construction_name: construction(d),
          outside_boundary_condition: bc,
          sun_exposure: outside && type !== "Floor" ? "SunExposed" : "NoSun",
          wind_exposure: outside ? "WindExposed" : "NoWind",
          vertices: pts.map(vertex),
        };
        if (bc === "Surface") pair(surfaces, polygonKey(pts), name, v);
        return put("BuildingSurface:Detailed", name, v);
      }
      for (const up of [true, false]) {
        const s = surface(levels, k, n, up),
          z = base + (up ? r.altura : 0),
          linked = s.links
            .filter((l) => l.confirmed)
            .map((l) => levels[k + (up ? 1 : -1)][l.index]);
        const pieces = strips(r),
          all = linked.length
            ? [...rs, ...levels[k + (up ? 1 : -1)]].flatMap(strips)
            : pieces;
        const xs = sorted(all.flatMap((b) => [b.x, b.x + b.largura])),
          ys = sorted(all.flatMap((b) => [b.y, b.y + b.profundidade]));
        for (let i = 1; i < xs.length; i++)
          for (let j = 1; j < ys.length; j++) {
            const x = xs[i - 1],
              X = xs[i],
              y = ys[j - 1],
              Y = ys[j],
              cx = (x + X) / 2,
              cy = (y + Y) / 2;
            if (!inside(pieces, cx, cy)) continue;
            const b = linked.find((b) => inside(strips(b), cx, cy));
            const pts = [
              [x, Y, z],
              [x, y, z],
              [X, y, z],
              [X, Y, z],
            ];
            const slab =
              (up ? r : b)?.lajeTermica || roofData("Pavimento acima");
            const d = b
              ? up
                ? slab
                : reversed(slab)
              : up
                ? r.tetoTermico || roofData(r.topo)
                : r.pisoTermico || start("Piso");
            if (
              b &&
              zoneIDs.get(
                sid(k + (up ? 1 : -1), levels[k + (up ? 1 : -1)].indexOf(b)),
              ) === zid
            ) {
              if (up) mass(d, (X - x) * (Y - y));
              continue;
            }
            const bc = b
              ? "Surface"
              : up
                ? r.topo === "Pavimento acima"
                  ? "Adiabatic"
                  : "Outdoors"
                : r.piso === "Solo"
                  ? "Ground"
                  : r.piso === "Exterior"
                    ? "Outdoors"
                    : "Adiabatic";
            if (!b && (bc === "Adiabatic" || (up && r.topo === "Em aberto")))
              warn(
                "Pisos sem condição e vizinhos não modelados são adiabáticos. Cobertura em aberto usa exemplo externo.",
              );
            face(
              up ? (b ? "Ceiling" : "Roof") : "Floor",
              up ? pts : pts.reverse(),
              d,
              bc,
            );
          }
      }
      edges(r).forEach((e, f) => {
        const p = r.paredes[f],
          segments = p.trechos || [],
          h = r.altura;
        const point = (x, y) => [
          r.x + e.x + ((e.u - e.x) * x) / e.length,
          r.y + e.y + ((e.v - e.y) * x) / e.length,
          base + y,
        ];
        const rect = (a, b, c, d) => [
          point(a, d),
          point(a, c),
          point(b, c),
          point(b, d),
        ];
        const cuts = sorted([
          0,
          e.length,
          ...segments.flatMap((t) => [t.from, t.until]),
        ]);
        const emitted = new Set();
        function wall(a, b, c, d, t) {
          if (b - a < 0.0001 || d - c < 0.0001) return;
          const bc = t
            ? "Surface"
            : ["Exterior", "Área externa coberta"].includes(p.contato)
              ? "Outdoors"
              : p.contato === "Solo"
                ? "Ground"
                : "Adiabatic";
          if (bc === "Adiabatic")
            warn(
              "Faces sem condição ou com vizinho não modelado foram tratadas como adiabáticas.",
            );
          const fallback = start("Parede");
          const material = t
            ? t.termica || (t.vizinho < n ? reversed(fallback) : fallback)
            : p.externa || p.termica || fallback;
          const internal = t && zoneIDs.get(sid(k, t.vizinho)) === zid;
          const parent = internal
            ? null
            : face("Wall", rect(a, b, c, d), material, bc);
          let net = (b - a) * (d - c);
          for (const o of p.aberturas) {
            if (
              o.x < a - 0.0001 ||
              o.x + o.largura > b + 0.0001 ||
              o.peitoril < c - 0.0001 ||
              o.peitoril + o.altura > d + 0.0001
            )
              continue;
            emitted.add(o);
            if (internal) {
              net -= o.largura * o.altura;
              continue;
            }
            if (ventilated(o) || bc === "Adiabatic" || bc === "Ground") {
              warn(
                "Vãos permanentes e aberturas em faces adiabáticas ou enterradas ficam fechados pela parede equivalente. Não há cálculo de fluxo por abertura.",
              );
              continue;
            }
            const data = o.termica || start(o.tipo),
              pts = rect(
                o.x,
                o.x + o.largura,
                o.peitoril,
                o.peitoril + o.altura,
              );
            const v = {
              building_surface_name: parent,
              construction_name: construction(data),
              surface_type: data.modelo === "Vidro" ? "Window" : "Door",
              number_of_vertices: 4,
            };
            pts.forEach((pt, index) => {
              for (const [key, val] of Object.entries(vertex(pt)))
                v[key.replace("vertex_", "vertex_" + (index + 1) + "_")] = val;
            });
            const label = parent + "W" + ++serial;
            if (t) pair(windows, polygonKey(pts), label, v);
            put("FenestrationSurface:Detailed", label, v);
          }
          if (internal && n < t.vizinho) mass(material, net);
        }
        for (let i = 1; i < cuts.length; i++) {
          const a = cuts[i - 1],
            b = cuts[i],
            t = segments.find(
              (t) => t.from <= a + 0.0001 && t.until >= b - 0.0001,
            );
          const limit = t ? Math.min(h, rs[t.vizinho].altura) : 0;
          if (t) wall(a, b, 0, limit, t);
          wall(a, b, limit, h);
        }
        if (emitted.size !== p.aberturas.length)
          throw Error("Revise os vãos no limite entre trechos de " + r.nome);
        if (p.avanco) {
          if (p.protecao === "Brise")
            warn("Brise aproximado por uma única proteção horizontal.");
          const extend = (x) => {
            const [X, Y, Z] = point(x, h);
            return [
              X + ((e.v - e.y) / e.length) * p.avanco,
              Y - ((e.u - e.x) / e.length) * p.avanco,
              Z,
            ];
          };
          put("Shading:Building:Detailed", room + "Shade" + f, {
            vertices: [
              point(0, h),
              extend(0),
              extend(e.length),
              point(e.length, h),
            ].map(vertex),
          });
        }
      });
    }
    base += Math.max(2.4, ...rs.map((r) => r.altura));
  }
  if (surfaces.size || windows.size)
    throw Error(
      "Superfícies não coincidentes. Confira as subdivisões antes de simular.",
    );
  const zones = Object.fromEntries(mapped);
  // Tag output columns with a reproducible identifier of these simulation inputs.
  let check = 0;
  const raw = JSON.stringify([obj, zones]);
  for (let i = 0; i < raw.length; i++)
    check = (Math.imul(check, 31) + raw.charCodeAt(i)) >>> 0;
  const token = "VAO" + check.toString(36).toUpperCase();
  const ideals = obj["ZoneHVAC:IdealLoadsAirSystem"];
  if (!ideals)
    throw Error(
      "O estudo de resfriamento exige ao menos uma zona climatizada.",
    );
  for (const name of Object.keys(ideals)) {
    ideals[token + name] = ideals[name];
    delete ideals[name];
  }
  for (const def of Object.values(obj["ZoneHVAC:EquipmentList"]))
    def.equipment[0].zone_equipment_name =
      token + def.equipment[0].zone_equipment_name;
  return { model: obj, warnings: [...warnings], zones, token, report };
}
export const specs = {
  lat: ["Latitude (°)", -90, 90],
  lon: ["Longitude (°)", -180, 180],
  utc: ["Fuso UTC (h)", -12, 14],
  alt: ["Altitude (m)", -300, 4000],
  day: ["Dia", 1, 31],
  month: ["Mês", 1, 12],
  dry: ["Bulbo seco máx. (°C)", -20, 60],
  wet: ["Bulbo úmido (°C)", -25, 50],
  range: ["Amplitude diária (K)", 0, 40],
  wind: ["Vento (m/s)", 0, 40],
  ground: ["Solo (°C)", 0, 45],
  target: ["Meta padrão (°C)", 10, 35],
  activity: ["Atividade (W/pessoa)", 40, 800],
};
export function validClimate(c) {
  return (
    !!c &&
    (c.customActivity === undefined || typeof c.customActivity === "boolean") &&
    Object.entries(specs).every(
      ([key, [, min, max]]) =>
        Number.isFinite(c[key]) && c[key] >= min && c[key] <= max,
    ) &&
    Number.isInteger(c.month) &&
    Number.isInteger(c.day) &&
    c.wet <= c.dry &&
    c.day <= new Date(Date.UTC(2025, c.month, 0)).getUTCDate()
  );
}
export function readCooling(csv, run) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const cols = head.split(",").map((v) => v.trim().toUpperCase());
  const peaks = Object.keys(run.model["ZoneHVAC:IdealLoadsAirSystem"]).map(
    (tag) => {
      const index = cols.indexOf(
        tag.toUpperCase() +
          ":ZONE IDEAL LOADS SUPPLY AIR TOTAL COOLING RATE [W](TIMESTEP)",
      );
      if (index < 0)
        throw Error(
          "Colunas incompatíveis. Reabra o projeto e as condições usados nesta simulação.",
        );
      return {
        index,
        name: run.zones[tag.toUpperCase().split("IDEAL").at(-1)],
        watts: -1,
      };
    },
  );
  if (lines.length !== 144)
    throw Error("Esperados 144 registros de dez minutos do dia de projeto.");
  const all = { name: "Pico simultâneo", watts: -1 };
  for (const [step, row] of lines.entries()) {
    const v = row.split(","),
      match = v[0].trim().match(/^(\d+)\/(\d+)\s+(\d+):(\d+):00$/);
    const day = run.model["SizingPeriod:DesignDay"].Summer;
    if (
      !match ||
      +match[1] !== day.month ||
      +match[2] !== day.day_of_month ||
      +match[3] * 60 + +match[4] !== 10 * (step + 1)
    )
      throw Error("Datas ou horários inconsistentes no CSV.");
    const time = match[2] + "/" + match[1] + " " + match[3] + ":" + match[4];
    let sum = 0;
    for (const p of peaks) {
      const watts = Number(v[p.index]);
      if (!v[p.index]?.trim() || !Number.isFinite(watts) || watts < 0)
        throw Error("Potência ausente ou inválida no CSV.");
      if (watts > p.watts) Object.assign(p, { time, watts });
      sum += watts;
    }
    if (sum > all.watts) Object.assign(all, { time, watts: sum });
  }
  return [all, ...peaks];
}
