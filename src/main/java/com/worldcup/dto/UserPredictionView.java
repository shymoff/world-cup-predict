package com.worldcup.dto;

import com.worldcup.model.Match;
import com.worldcup.model.Prediction;
import com.worldcup.service.RankingService;

/**
 * Typ JEDNEGO uzytkownika na konkretny mecz - widoczny dla innych po zablokowaniu meczu.
 */
public class UserPredictionView {

    private final String username;
    private final Integer score1;
    private final Integer score2;
    private final String advancingCode;
    private final Integer pointsEarned;

    public UserPredictionView(Match m, Prediction p) {
        this.username = p.getUsername();
        this.score1 = p.getScore1();
        this.score2 = p.getScore2();
        this.advancingCode = m.isFirstLeg() ? null : p.getAdvancingCode();
        this.pointsEarned = computePoints(m, p);
    }

    private static Integer computePoints(Match m, Prediction p) {
        if (m.getActualScore1() == null || m.getActualScore2() == null
                || p.getScore1() == null || p.getScore2() == null) {
            return null;
        }
        return RankingService.earnedFor(m, p);
    }

    public String getUsername() {
        return username;
    }

    public Integer getScore1() {
        return score1;
    }

    public Integer getScore2() {
        return score2;
    }

    public String getAdvancingCode() {
        return advancingCode;
    }

    public Integer getPointsEarned() {
        return pointsEarned;
    }
}
