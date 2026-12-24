package com.chatapp.websocket.mapper;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.Map;

/** Reads and writes the chat_messages.reactions column ({"<user id>": "<emoji>"}). */
public final class ReactionsJson {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<LinkedHashMap<String, String>> TYPE = new TypeReference<>() {
    };

    private ReactionsJson() {
    }

    /** Never throws: a corrupt value reads as "no reactions". Returns null when there are none. */
    public static Map<String, String> parse(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            Map<String, String> map = MAPPER.readValue(json, TYPE);
            return map == null || map.isEmpty() ? null : map;
        } catch (Exception e) {
            return null;
        }
    }

    /** Null for an empty map, so messages without reactions keep a null column. */
    public static String write(Map<String, String> reactions) {
        if (reactions == null || reactions.isEmpty()) {
            return null;
        }
        try {
            return MAPPER.writeValueAsString(reactions);
        } catch (Exception e) {
            throw new IllegalStateException("Could not serialise reactions", e);
        }
    }
}
