// B-30 Ví voucher
import React, { useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ticket } from 'lucide-react-native';
import { api, errorMessage } from '@/api/client';
import type { Voucher } from '@/api/types';
import { useCart } from '@/context/cart';
import { isExpired, VoucherTicket } from '@/components/vouchers';
import { Button, EmptyState, Input, Loading, Row, Screen, SegmentTabs, Text, TopAppBar } from '@/components/ui';
import { colors } from '@/theme';
import { exitFlow } from '@/utils/nav';

type Tab = 'open' | 'used';

export default function VoucherWallet() {
  const qc = useQueryClient();
  const cart = useCart();
  const [tab, setTab] = useState<Tab>('open');
  const [code, setCode] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['vouchers'],
    queryFn: async () => (await api.get<Voucher[]>('/orders/vouchers')).data,
  });
  const claim = useMutation({
    mutationFn: async () => (await api.post<Voucher>('/orders/vouchers/claim', { code })).data,
    onSuccess: (v) => {
      setCode('');
      setTab('open');
      qc.invalidateQueries({ queryKey: ['vouchers'] });
      Alert.alert('Đã lưu voucher', v.title ?? v.code);
    },
    onError: (e) => Alert.alert('Không áp dụng được', errorMessage(e)),
  });

  const open = (data ?? []).filter((v) => !v.used && !isExpired(v));
  const used = (data ?? []).filter((v) => v.used || isExpired(v));
  const list = tab === 'open' ? open : used;
  // With a cart, tickets show whether they fit it; "Dùng ngay" applies the voucher to checkout.
  const fit = cart.count ? { subtotal: cart.subtotal, categories: cart.items.map((i) => i.bag.category) } : undefined;
  const useNow = (v: Voucher) => {
    if (!cart.count) return exitFlow('/buyer/home');
    cart.setCheckout({ voucherId: v._id });
    router.push(cart.checkout.slot ? '/buyer/checkout' : '/buyer/cart');
  };

  return (
    <Screen padded={false} header={<TopAppBar title="Voucher của tôi" />}>
      <View style={s.top}>
        <Text variant="bodySMedium">Mã voucher</Text>
        <Row gap={12}>
          <Input
            placeholder="Nhập mã voucher"
            autoCapitalize="characters"
            value={code}
            onChangeText={setCode}
            onSubmitEditing={() => code.trim() && !claim.isPending && claim.mutate()}
            containerStyle={{ flex: 1 }}
          />
          <Button label="Áp dụng" full={false} disabled={!code.trim()} loading={claim.isPending} onPress={() => claim.mutate()} />
        </Row>
        <SegmentTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'open', label: `Có thể dùng (${open.length})` },
            { key: 'used', label: `Đã dùng (${used.length})` },
          ]}
        />
      </View>
      {isLoading ? (
        <Loading />
      ) : error && !data ? (
        <Text color={colors.error} style={{ padding: 20 }}>
          {errorMessage(error)}
        </Text>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(v) => v._id}
          contentContainerStyle={s.list}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          renderItem={({ item }) => <VoucherTicket voucher={item} cart={fit} onPress={tab === 'open' ? () => useNow(item) : undefined} />}
          ListEmptyComponent={
            <EmptyState icon={Ticket} title={tab === 'open' ? 'Chưa có voucher' : 'Chưa dùng voucher nào'} message={tab === 'open' ? 'Nhập mã ở trên để lưu voucher.' : undefined} />
          }
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  top: { paddingHorizontal: 20, paddingTop: 4, gap: 8 },
  list: { padding: 20 },
});
