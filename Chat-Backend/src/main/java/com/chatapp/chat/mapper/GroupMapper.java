package com.chatapp.chat.mapper;

import com.chatapp.chat.dto.GroupDto;
import com.chatapp.chat.dto.GroupMemberDto;
import com.chatapp.chat.entity.ChatGroup;
import com.chatapp.chat.entity.GroupMember;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import java.util.List;

@Mapper(componentModel = "spring")
public interface GroupMapper {

    @Mapping(target = "memberCount", expression = "java(group.getMembers() != null ? group.getMembers().size() : 0)")
    @Mapping(target = "lastMessage", ignore = true)
    @Mapping(target = "lastMessageTime", ignore = true)
    @Mapping(target = "groupImage", source = "groupImageUrl")
    GroupDto toDto(ChatGroup group);

    @Mapping(target = "name", ignore = true)
    @Mapping(target = "profileImage", ignore = true)
    GroupMemberDto toMemberDto(GroupMember member);

    List<GroupDto> toDtoList(List<ChatGroup> groups);

    List<GroupMemberDto> toMemberDtoList(List<GroupMember> members);
}
