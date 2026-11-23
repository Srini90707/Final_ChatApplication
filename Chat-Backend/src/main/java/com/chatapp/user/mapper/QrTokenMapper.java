package com.chatapp.user.mapper;

import com.chatapp.user.dto.QrTokenDto;
import com.chatapp.user.entity.QrInviteToken;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;

import java.util.List;

@Mapper(componentModel = "spring")
public interface QrTokenMapper {

    @Mapping(target = "qrLink", source = "token", qualifiedByName = "buildQrLink")
    QrTokenDto toDto(QrInviteToken entity);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    QrInviteToken toEntity(QrTokenDto dto);

    List<QrTokenDto> toDtoList(List<QrInviteToken> entities);

    @Named("buildQrLink")
    default String buildQrLink(String token) {
        if (token == null || token.isBlank()) {
            return null;
        }
        return "chatapp://add?t=" + token.trim();
    }
}
