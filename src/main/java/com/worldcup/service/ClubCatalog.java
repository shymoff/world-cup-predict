package com.worldcup.service;

import com.worldcup.dto.ClubOption;

import java.util.List;

/**
 * Globalny slownik klubow z herbami - odpowiednik {@link CountryCatalog} dla rozgrywek klubowych.
 * Herby maja stale adresy wg numeru klubu w football-data.org i nie wymagaja klucza API.
 * Numery sprawdzono, ogladajac kazdy herb; klub spoza listy admin dodaje recznie z adresem herbu.
 */
public final class ClubCatalog {

    private ClubCatalog() {
    }

    public static final List<ClubOption> CLUBS = List.of(
            // Anglia
            club("arsenal", "Arsenal", 57),
            club("aston-villa", "Aston Villa", 58),
            club("bournemouth", "Bournemouth", 1044),
            club("brighton", "Brighton", 397),
            club("chelsea", "Chelsea", 61),
            club("crystal-palace", "Crystal Palace", 354),
            club("liverpool", "Liverpool", 64),
            club("manchester-city", "Manchester City", 65),
            club("manchester-united", "Manchester United", 66),
            club("newcastle-united", "Newcastle United", 67),
            club("nottingham-forest", "Nottingham Forest", 351),
            club("tottenham", "Tottenham", 73),
            // Hiszpania
            club("athletic-bilbao", "Athletic Bilbao", 77),
            club("atletico-madryt", "Atlético Madryt", 78),
            club("barcelona", "Barcelona", 81),
            club("celta-vigo", "Celta Vigo", 558),
            club("girona", "Girona", 298),
            club("real-betis", "Real Betis", 90),
            club("real-madryt", "Real Madryt", 86),
            club("real-sociedad", "Real Sociedad", 92),
            club("sevilla", "Sevilla", 559),
            club("villarreal", "Villarreal", 94),
            // Niemcy
            club("bayer-leverkusen", "Bayer Leverkusen", 3),
            club("bayern-monachium", "Bayern Monachium", 5),
            club("borussia-dortmund", "Borussia Dortmund", 4),
            club("borussia-monchengladbach", "Borussia Mönchengladbach", 18),
            club("eintracht-frankfurt", "Eintracht Frankfurt", 19),
            club("freiburg", "Freiburg", 17),
            club("hoffenheim", "Hoffenheim", 2),
            club("rb-lipsk", "RB Lipsk", 721),
            club("vfb-stuttgart", "VfB Stuttgart", 10),
            // Włochy
            club("atalanta", "Atalanta", 102),
            club("bologna", "Bologna", 103),
            club("como", "Como", 7397),
            club("fiorentina", "Fiorentina", 99),
            club("inter-mediolan", "Inter Mediolan", 108),
            club("juventus", "Juventus", 109),
            club("lazio", "Lazio", 110),
            club("milan", "Milan", 98),
            club("napoli", "Napoli", 113),
            club("roma", "Roma", 100),
            // Francja
            club("brest", "Brest", 512),
            club("lens", "Lens", 546),
            club("lille", "Lille", 521),
            club("lyon", "Lyon", 523),
            club("marsylia", "Marsylia", 516),
            club("monaco", "Monaco", 548),
            club("nice", "Nice", 522),
            club("paris-saint-germain", "Paris Saint-Germain", 524),
            club("rennes", "Rennes", 529),
            club("strasbourg", "Strasbourg", 576),
            // Portugalia i Holandia
            club("benfica", "Benfica", 1903),
            club("braga", "Braga", 5613),
            club("porto", "Porto", 503),
            club("sporting-cp", "Sporting CP", 498),
            club("ajax", "Ajax", 678),
            club("az-alkmaar", "AZ Alkmaar", 682),
            club("feyenoord", "Feyenoord", 675),
            club("psv-eindhoven", "PSV Eindhoven", 674),
            club("twente", "Twente", 666),
            // Pozostale
            club("aek-ateny", "AEK Ateny", 1899),
            club("anderlecht", "Anderlecht", 726),
            club("besiktas", "Beşiktaş", 600),
            club("bodo-glimt", "Bodø/Glimt", 5721),
            club("celtic", "Celtic", 732),
            club("club-brugge", "Club Brugge", 851),
            club("crvena-zvezda", "Crvena zvezda", 7283),
            club("dinamo-zagrzeb", "Dinamo Zagrzeb", 755),
            club("fc-basel", "FC Basel", 729),
            club("fc-kobenhavn", "FC København", 1876),
            club("fenerbahce", "Fenerbahçe", 613),
            club("galatasaray", "Galatasaray", 610),
            club("malmo-ff", "Malmö FF", 749),
            club("olympiakos", "Olympiakos", 654),
            club("qarabag", "Qarabağ", 611),
            club("rb-salzburg", "RB Salzburg", 1877),
            club("slavia-praga", "Slavia Praga", 930),
            club("sparta-praga", "Sparta Praga", 907),
            club("sturm-graz", "Sturm Graz", 2021),
            club("szachtar-donieck", "Szachtar Donieck", 1887),
            club("union-saint-gilloise", "Union Saint-Gilloise", 3929),
            club("viktoria-pilzno", "Viktoria Pilzno", 1881),
            club("young-boys", "Young Boys", 1871),
            // Brak sprawdzonego herbu w football-data.org - adres z TheSportsDB
            new ClubOption("lask", "LASK", "https://r2.thesportsdb.com/images/media/team/badge/oox26l1683556395.png"),
            new ClubOption("slovan-bratyslawa", "Slovan Bratysława", "https://r2.thesportsdb.com/images/media/team/badge/uzkg701781199823.png"),
            new ClubOption("viking", "Viking", "https://r2.thesportsdb.com/images/media/team/badge/9mzq961590148192.png")
    );

    private static ClubOption club(String code, String name, int footballDataId) {
        return new ClubOption(code, name, "https://crests.football-data.org/" + footballDataId + ".png");
    }
}
