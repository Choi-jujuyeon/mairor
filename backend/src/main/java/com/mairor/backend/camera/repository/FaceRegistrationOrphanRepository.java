package com.mairor.backend.camera.repository;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Repository;

/** Finds registrations whose owning login session has ended. */
@Repository
public class FaceRegistrationOrphanRepository {

  private final JdbcTemplate jdbc;
  private final FindByIndexNameSessionRepository<? extends Session> sessions;

  public FaceRegistrationOrphanRepository(
      JdbcTemplate jdbc, FindByIndexNameSessionRepository<? extends Session> sessions) {
    this.jdbc = jdbc;
    this.sessions = sessions;
  }

  public List<Orphan> findMissingSessions(int limit) {
    if (limit < 1) {
      return List.of();
    }
    int pageSize = Math.max(limit, 100);
    int offset = 0;
    List<Orphan> missing = new ArrayList<>();
    Map<UUID, Set<String>> activeSessionsByUser = new HashMap<>();
    while (missing.size() < limit) {
      List<Candidate> candidates =
          jdbc.query(
              "select r.id, r.user_id, r.session_id from face_registrations r"
                  + " where r.status = 'REGISTERED' and r.discarded_at is null"
                  + " order by r.created_at, r.id limit ? offset ?",
              (rs, row) ->
                  new Candidate(
                      rs.getObject("id", UUID.class),
                      rs.getObject("user_id", UUID.class),
                      rs.getString("session_id")),
              pageSize,
              offset);
      if (candidates.isEmpty()) {
        break;
      }
      for (Candidate candidate : candidates) {
        Set<String> activeIds =
            activeSessionsByUser.computeIfAbsent(candidate.userId(), this::activeSessionIdsFor);
        if (!activeIds.contains(candidate.sessionId())) {
          missing.add(new Orphan(candidate.registrationId(), candidate.userId()));
          if (missing.size() == limit) {
            break;
          }
        }
      }
      offset += candidates.size();
      if (candidates.size() < pageSize) {
        break;
      }
    }
    return missing;
  }

  public boolean sessionExists(String sessionId) {
    Session session = sessions.findById(sessionId);
    return session != null && !session.isExpired();
  }

  private Set<String> activeSessionIdsFor(UUID userId) {
    Set<String> ids = new HashSet<>();
    for (Session session : sessions.findByPrincipalName(userId.toString()).values()) {
      if (!session.isExpired()) {
        ids.add(session.getId());
      }
    }
    return ids;
  }

  private record Candidate(UUID registrationId, UUID userId, String sessionId) {}

  public record Orphan(UUID registrationId, UUID userId) {}
}
