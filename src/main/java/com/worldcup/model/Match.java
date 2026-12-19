package com.worldcup.model;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

/**
 * Pojedynczy mecz fazy grupowej MS 2026 (wspolny dla wszystkich uzytkownikow).
 * Wyniki typowane przez uzytkownikow trzymane sa osobno w encji {@link Prediction}.
 * Rzeczywisty wynik (po zakonczeniu meczu) trzymany jest w polach actualScore1/2.
 */
@Entity
@Table(indexes = @Index(name = "idx_match_tournament", columnList = "tournamentId"))
public class Match {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Turniej, do ktorego nalezy mecz. Nullowalne: kolumna dochodzi do istniejacej tabeli,
    // a backfill starych meczow robi TournamentBootstrap przy starcie.
    private Long tournamentId;

    private String groupName;   // litera grupy: A..L
    private String date;        // data "dnia meczowego" w formacie ISO, np. "2026-06-11" (sluzy do grupowania)
    private String kickoffUtc;  // dokladny moment startu w UTC, np. "2026-06-11T19:00:00Z"

    private String team1Name;
    private String team1Code;   // kod ISO do flagi, np. "pl"
    private String team1En;     // nazwa angielska (do wyszukiwania wyniku w API)
    private String team2Name;
    private String team2Code;
    private String team2En;

    private Integer actualScore1; // rzeczywisty wynik (uzupelniany automatycznie po meczu)
    private Integer actualScore2;
    private boolean pointsAwarded; // czy punkty za ten mecz zostaly juz przyznane

    // Faza pucharowa: nazwa rundy ("1/16", "1/8", "Cwiercfinal", "Polfinal", "Mecz o 3. miejsce",
    // "Final"). null => mecz fazy grupowej.
    private String roundName;
    // Faza pucharowa: kod ISO druzyny, ktora awansowala do nastepnej fazy (po ew. karnych).
    // Dla rozstrzygnietych meczow rowny zwyciezcy; przy remisie uzupelniany osobno (karne).
    private String advancingCode;
    // Dwumecz: 1 = pierwszy mecz, 2 = rewanz, null = pojedynczy mecz. Oba mecze wskazuja na siebie
    // przez otherLegId, a druzyne awansujaca (advancingCode) trzyma tylko rewanz.
    private Integer leg;
    private Long otherLegId;
    // Identyfikator meczu w football-data.org (klucz do synchronizacji meczow pucharowych).
    private Long externalId;

    public Match() {
    }

    public Match(String groupName, String date, String kickoffUtc,
                 String team1Name, String team1Code, String team1En,
                 String team2Name, String team2Code, String team2En) {
        this.groupName = groupName;
        this.date = date;
        this.kickoffUtc = kickoffUtc;
        this.team1Name = team1Name;
        this.team1Code = team1Code;
        this.team1En = team1En;
        this.team2Name = team2Name;
        this.team2Code = team2Code;
        this.team2En = team2En;
    }

    public Long getId() {
        return id;
    }

    public Long getTournamentId() {
        return tournamentId;
    }

    public void setTournamentId(Long tournamentId) {
        this.tournamentId = tournamentId;
    }

    public String getGroupName() {
        return groupName;
    }

    public void setGroupName(String groupName) {
        this.groupName = groupName;
    }

    public String getDate() {
        return date;
    }

    public void setDate(String date) {
        this.date = date;
    }

    public String getKickoffUtc() {
        return kickoffUtc;
    }

    public void setKickoffUtc(String kickoffUtc) {
        this.kickoffUtc = kickoffUtc;
    }

    public String getTeam1Name() {
        return team1Name;
    }

    public void setTeam1Name(String team1Name) {
        this.team1Name = team1Name;
    }

    public String getTeam1Code() {
        return team1Code;
    }

    public void setTeam1Code(String team1Code) {
        this.team1Code = team1Code;
    }

    public String getTeam1En() {
        return team1En;
    }

    public void setTeam1En(String team1En) {
        this.team1En = team1En;
    }

    public String getTeam2Name() {
        return team2Name;
    }

    public void setTeam2Name(String team2Name) {
        this.team2Name = team2Name;
    }

    public String getTeam2Code() {
        return team2Code;
    }

    public void setTeam2Code(String team2Code) {
        this.team2Code = team2Code;
    }

    public String getTeam2En() {
        return team2En;
    }

    public void setTeam2En(String team2En) {
        this.team2En = team2En;
    }

    public Integer getActualScore1() {
        return actualScore1;
    }

    public void setActualScore1(Integer actualScore1) {
        this.actualScore1 = actualScore1;
    }

    public Integer getActualScore2() {
        return actualScore2;
    }

    public void setActualScore2(Integer actualScore2) {
        this.actualScore2 = actualScore2;
    }

    public boolean isPointsAwarded() {
        return pointsAwarded;
    }

    public void setPointsAwarded(boolean pointsAwarded) {
        this.pointsAwarded = pointsAwarded;
    }

    public String getRoundName() {
        return roundName;
    }

    public void setRoundName(String roundName) {
        this.roundName = roundName;
    }

    public boolean isKnockout() {
        return roundName != null;
    }

    public Integer getLeg() {
        return leg;
    }

    public void setLeg(Integer leg) {
        this.leg = leg;
    }

    public Long getOtherLegId() {
        return otherLegId;
    }

    public void setOtherLegId(Long otherLegId) {
        this.otherLegId = otherLegId;
    }

    public boolean isTwoLegged() {
        return leg != null;
    }

    public boolean isFirstLeg() {
        return leg != null && leg == 1;
    }

    public boolean isSecondLeg() {
        return leg != null && leg == 2;
    }

    public String getAdvancingCode() {
        return advancingCode;
    }

    public void setAdvancingCode(String advancingCode) {
        this.advancingCode = advancingCode;
    }

    public Long getExternalId() {
        return externalId;
    }

    public void setExternalId(Long externalId) {
        this.externalId = externalId;
    }

    /** Czy znamy juz obie druzyny (mecze pucharowe sa tworzone zanim padna rozstrzygniecia grup). */
    public boolean hasTeams() {
        return team1Code != null && team2Code != null;
    }
}
