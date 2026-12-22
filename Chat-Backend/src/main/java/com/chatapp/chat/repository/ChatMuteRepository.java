package com.chatapp.chat.repository;

import com.chatapp.chat.entity.ChatMute;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface ChatMuteRepository extends JpaRepository<ChatMute, String> {

    Optional<ChatMute> findByUserIdAndTargetId(String userId, String targetId);

    @Query("SELECT cm FROM ChatMute cm WHERE cm.userId = :userId AND (cm.mutedUntil IS NULL OR cm.mutedUntil > :now)")
    List<ChatMute> findActiveMutesByUserId(@Param("userId") String userId, @Param("now") LocalDateTime now);

    @Query("SELECT COUNT(cm) > 0 FROM ChatMute cm WHERE cm.userId = :userId AND cm.targetId = :targetId AND (cm.mutedUntil IS NULL OR cm.mutedUntil > :now)")
    boolean isMuted(@Param("userId") String userId, @Param("targetId") String targetId, @Param("now") LocalDateTime now);

    /** Which of the given users currently have this conversation muted (one query per group message). */
    @Query("SELECT cm.userId FROM ChatMute cm WHERE cm.targetId = :targetId AND cm.userId IN :userIds AND (cm.mutedUntil IS NULL OR cm.mutedUntil > :now)")
    List<String> findMutedUserIds(@Param("targetId") String targetId,
                                  @Param("userIds") java.util.Collection<String> userIds,
                                  @Param("now") LocalDateTime now);

    @Modifying
    @Query("DELETE FROM ChatMute cm WHERE cm.userId = :userId AND cm.targetId = :targetId")
    void deleteByUserIdAndTargetId(@Param("userId") String userId, @Param("targetId") String targetId);
}

