package com.chatapp.user.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/** One page of Discover People (search included), so the app never downloads the whole user table. */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DiscoverPageDto {
    private List<DiscoverUserDto> content;
    private int page;
    private int size;
    private boolean hasMore;
}
