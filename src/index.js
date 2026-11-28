// Worker für speedtest.pjanssen.cc
// - /api/ip liefert die Verbindungsdaten des Besuchers (nichts wird gespeichert)
// - alles andere kommt aus dem Ordner "public" (die Webseite selbst)

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/ip") {
      const cf = request.cf || {};
      const daten = {
        ip: request.headers.get("CF-Connecting-IP") || "unbekannt",
        provider: cf.asOrganization || null,
        asn: cf.asn || null,
        stadt: cf.city || null,
        region: cf.region || null,
        land: cf.country || null,
        zeitzone: cf.timezone || null,
        standort: cf.colo || null,
        protokoll: cf.httpProtocol || null,
        tls: cf.tlsVersion || null,
      };
      return new Response(JSON.stringify(daten), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
