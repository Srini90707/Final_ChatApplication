package com.chatapp.meetsafe.mapper;

import com.chatapp.meetsafe.dto.MeetSafeSessionDto;
import com.chatapp.meetsafe.dto.StartMeetSafeRequest;
import com.chatapp.meetsafe.entity.MeetSafeSession;
import com.chatapp.meetsafe.enums.MeetSafeStatus;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

@Mapper(componentModel = "spring")
public interface MeetSafeMapper {

    @Mapping(target = "secondsRemaining", source = "entity", qualifiedByName = "calculateSecondsRemaining")
    @Mapping(target = "userName", ignore = true)
    @Mapping(target = "userProfileImage", ignore = true)
    @Mapping(target = "trustedFriendName", ignore = true)
    @Mapping(target = "trustedFriendProfileImage", ignore = true)
    @Mapping(target = "isInitiator", ignore = true)
    MeetSafeSessionDto toDto(MeetSafeSession entity);

    List<MeetSafeSessionDto> toDtoList(List<MeetSafeSession> entities);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "userId", ignore = true)
    @Mapping(target = "status", expression = "java(com.chatapp.meetsafe.enums.MeetSafeStatus.ACTIVE)")
    @Mapping(target = "lastLatitude", source = "initialLatitude")
    @Mapping(target = "lastLongitude", source = "initialLongitude")
    @Mapping(target = "lastAccuracy", source = "initialAccuracy")
    @Mapping(target = "batteryLevel", source = "batteryLevel")
    @Mapping(target = "emergencyTriggered", constant = "false")
    @Mapping(target = "emergencyTriggeredAt", ignore = true)
    @Mapping(target = "endedAt", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "startedAt", expression = "java(java.time.LocalDateTime.now())")
    @Mapping(target = "checkinExpectedAt", expression = "java(java.time.LocalDateTime.now().plusMinutes(request.getDurationMinutes()))")
    @Mapping(target = "checkinDeadline", expression = "java(java.time.LocalDateTime.now().plusMinutes(request.getDurationMinutes() + 5))")
    MeetSafeSession toEntity(StartMeetSafeRequest request);

    @Named("calculateSecondsRemaining")
    default Long calculateSecondsRemaining(MeetSafeSession entity) {
        if (entity == null || entity.getCheckinExpectedAt() == null || entity.isEnded()) {
            return 0L;
        }
        long seconds = Duration.between(LocalDateTime.now(), entity.getCheckinExpectedAt()).getSeconds();
        return Math.max(0L, seconds);
    }
}
