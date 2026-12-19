package com.worldcup.service;

import com.worldcup.model.Match;
import com.worldcup.model.Prediction;
import com.worldcup.repository.MatchRepository;
import com.worldcup.repository.PredictionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Objects;

/**
 * Dwumecze fazy pucharowej: para meczow z zamienionymi gospodarzami, w ktorej awans wynika
 * z sumy bramek. Druzyne awansujaca trzyma wylacznie rewanz (Match.advancingCode).
 * Wolane z AdminController w ramach jego transakcji.
 */
@Service
public class TwoLegService {

    private final MatchRepository matchRepository;
    private final PredictionRepository predictionRepository;

    public TwoLegService(MatchRepository matchRepository, PredictionRepository predictionRepository) {
        this.matchRepository = matchRepository;
        this.predictionRepository = predictionRepository;
    }

    /** Laczy dwa istniejace mecze w dwumecz, zachowujac oddane na nie typy. */
    public void link(Match first, Match second) {
        if (first.getId().equals(second.getId())) {
            throw badRequest("Mecz nie może być rewanżem samego siebie");
        }
        if (first.isTwoLegged() || second.isTwoLegged()) {
            throw badRequest("Jeden z tych meczów należy już do innego dwumeczu");
        }
        if (!Objects.equals(first.getTournamentId(), second.getTournamentId())
                || !first.isKnockout() || !Objects.equals(first.getRoundName(), second.getRoundName())) {
            throw badRequest("Oba mecze dwumeczu muszą być z tej samej rundy fazy pucharowej");
        }
        if (!Objects.equals(first.getTeam1Code(), second.getTeam2Code())
                || !Objects.equals(first.getTeam2Code(), second.getTeam1Code())) {
            throw badRequest("W rewanżu muszą grać te same drużyny z zamienionym gospodarzem");
        }
        requireOrder(first, second);

        String advancing = null;
        if (hasResult(second)) {
            if (!hasResult(first)) {
                throw badRequest("Rewanż ma już wynik, a pierwszy mecz nie - uzupełnij najpierw pierwszy mecz");
            }
            advancing = aggregateWinner(first, second);
            if (advancing == null) {
                throw badRequest("Suma bramek jest równa - wyczyść wynik rewanżu, połącz mecze i wpisz go ponownie");
            }
        }

        first.setLeg(1);
        first.setOtherLegId(second.getId());
        first.setAdvancingCode(null);
        second.setLeg(2);
        second.setOtherLegId(first.getId());
        second.setAdvancingCode(advancing);
        matchRepository.saveAll(List.of(first, second));

        // Dotad zwyciezca typowanego wyniku byl zarazem typem na awans - zachowujemy go w rewanzu.
        for (Prediction p : predictionRepository.findByMatchId(second.getId())) {
            if (p.getAdvancingCode() != null || p.getScore1() == null || p.getScore2() == null
                    || p.getScore1().equals(p.getScore2())) {
                continue;
            }
            p.setAdvancingCode(p.getScore1() > p.getScore2() ? second.getTeam1Code() : second.getTeam2Code());
            predictionRepository.save(p);
        }
    }

    /** Rozdziela dwumecz na dwa pojedyncze mecze; bez wynikow, bo liczylyby sie inaczej. */
    public void unlink(Match match) {
        Match other = other(match);
        if (hasResult(match) || (other != null && hasResult(other))) {
            throw badRequest("Najpierw wyczyść wyniki obu meczów dwumeczu");
        }
        clearLink(match);
        if (other != null) {
            clearLink(other);
        }
    }

    /** Po usunieciu jednego z meczow drugi staje sie zwyklym meczem pucharowym. */
    public void beforeDelete(Match match) {
        if (!match.isTwoLegged()) {
            return;
        }
        Match other = other(match);
        if (other == null) {
            return;
        }
        if (hasResult(other)) {
            throw badRequest("Drugi mecz tego dwumeczu ma już wynik - najpierw go wyczyść");
        }
        clearLink(other);
    }

    /** Po edycji jednego meczu przenosi druzyny i runde na drugi (z zamienionym gospodarzem). */
    public void afterEdit(Match match) {
        if (!match.isTwoLegged()) {
            return;
        }
        if (!match.isKnockout()) {
            throw badRequest("Dwumecz musi być w fazie pucharowej - najpierw rozłącz mecze");
        }
        Match other = other(match);
        if (other == null) {
            return;
        }
        other.setTeam1Code(match.getTeam2Code());
        other.setTeam1Name(match.getTeam2Name());
        other.setTeam2Code(match.getTeam1Code());
        other.setTeam2Name(match.getTeam1Name());
        other.setRoundName(match.getRoundName());

        Match first = match.isFirstLeg() ? match : other;
        Match second = match.isFirstLeg() ? other : match;
        requireOrder(first, second);
        if (hasResult(first) && hasResult(second)) {
            String winner = aggregateWinner(first, second);
            if (winner != null) {
                second.setAdvancingCode(winner);
            } else if (!plays(second, second.getAdvancingCode())) {
                second.setAdvancingCode(null);
            }
        }
        matchRepository.save(other);
    }

    /** Wpisuje wynik meczu dwumeczu i ustala awans z sumy bramek (karne tylko przy rownej sumie). */
    public void setResult(Match match, int score1, int score2, String requestedAdvancing) {
        Match other = other(match);
        if (other == null) {
            throw badRequest("Brakuje drugiego meczu tego dwumeczu");
        }
        if (match.isSecondLeg() && !hasResult(other)) {
            throw badRequest("Najpierw wpisz wynik pierwszego meczu");
        }
        match.setActualScore1(score1);
        match.setActualScore2(score2);

        if (match.isFirstLeg()) {
            match.setAdvancingCode(null);
            if (hasResult(other)) {
                String winner = aggregateWinner(match, other);
                if (winner == null) {
                    throw badRequest("Po tej zmianie suma bramek byłaby równa - wyczyść wynik rewanżu, "
                            + "popraw pierwszy mecz i wpisz rewanż ponownie");
                }
                other.setAdvancingCode(winner);
                matchRepository.save(other);
            }
            return;
        }

        String winner = aggregateWinner(other, match);
        if (winner == null) {
            if (!plays(match, requestedAdvancing)) {
                throw badRequest("Suma bramek dwumeczu jest równa - wskaż drużynę, która awansowała");
            }
            winner = requestedAdvancing;
        }
        match.setAdvancingCode(winner);
    }

    /** Wyniku pierwszego meczu nie mozna usunac spod rewanzu, bo awans stracilby podstawe. */
    public void beforeClearResult(Match match) {
        if (!match.isFirstLeg()) {
            return;
        }
        Match other = other(match);
        if (other != null && hasResult(other)) {
            throw badRequest("Najpierw wyczyść wynik rewanżu");
        }
    }

    /** Kod druzyny lepszej w sumie bramek; null = rowno (decyduja karne). */
    static String aggregateWinner(Match first, Match second) {
        int secondHost = second.getActualScore1() + first.getActualScore2();
        int secondGuest = second.getActualScore2() + first.getActualScore1();
        if (secondHost == secondGuest) {
            return null;
        }
        return secondHost > secondGuest ? second.getTeam1Code() : second.getTeam2Code();
    }

    private Match other(Match match) {
        return match.getOtherLegId() == null ? null
                : matchRepository.findById(match.getOtherLegId()).orElse(null);
    }

    private void clearLink(Match match) {
        match.setLeg(null);
        match.setOtherLegId(null);
        matchRepository.save(match);
    }

    private static void requireOrder(Match first, Match second) {
        if (!Instant.parse(second.getKickoffUtc()).isAfter(Instant.parse(first.getKickoffUtc()))) {
            throw badRequest("Rewanż musi być później niż pierwszy mecz");
        }
    }

    private static boolean hasResult(Match match) {
        return match.getActualScore1() != null && match.getActualScore2() != null;
    }

    private static boolean plays(Match match, String code) {
        return code != null && (code.equals(match.getTeam1Code()) || code.equals(match.getTeam2Code()));
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
