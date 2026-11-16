package com.mairor.backend.executions.repository;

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

/** Finds in-progress executions whose owning login session no longer exists. */
@Repository
public class GuideExecutionOrphanRepository {

  private final JdbcTemplate jdbc;
  private final FindByIndexNameSessionRepository<? extends Session> sessions;

  public GuideExecutionOrphanRepository(
      JdbcTemplate jdbc, FindByIndexNameSessionRepository<? extends Session> sessions) {
    this.jdbc = jdbc;
    this.sessions = sessions;
  }

  public List<OrphanExecution> findMissingSessions(int limit) {
    if (limit < 1) {
      return List.of();
    }
    int pageSize = Math.max(limit, 100);
    int offset = 0;
    List<OrphanExecution> missing = new ArrayList<>();
    Map<UUID, Set<String>> activeSessionsByUser = new HashMap<>();
    while (missing.size() < limit) {
      List<OrphanExecution> candidates =
          jdbc.query(
              "select e.user_id, e.session_id from guide_executions e"
                  + " where e.status = 'IN_PROGRESS'"
                  + " order by e.created_at, e.id limit ? offset ?",
              (rs, row) ->
                  new OrphanExecution(
                      rs.getObject("user_id", UUID.class), rs.getString("session_id")),
              pageSize,
              offset);
      if (candidates.isEmpty()) {
        break;
      }
      for (OrphanExecution candidate : candidates) {
        Set<String> activeIds =
            activeSessionsByUser.computeIfAbsent(candidate.userId(), this::activeSessionIdsFor);
        if (!activeIds.contains(candidate.sessionId())) {
          missing.add(candidate);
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

  private Set<String> activeSessionIdsFor(UUID userId) {
    Set<String> ids = new HashSet<>();
    for (Session session : sessions.findByPrincipalName(userId.toString()).values()) {
      if (!session.isExpired()) {
        ids.add(session.getId());
      }
    }
    return ids;
  }

  public record OrphanExecution(UUID userId, String sessionId) {}
}
